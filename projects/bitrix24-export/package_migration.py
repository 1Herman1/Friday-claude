"""Build a local data room from a read-only CRM snapshot. Safe to publish code only."""
from pathlib import Path
import tempfile, hashlib, json, sqlite3, os, re, sys, shutil
import csv
from collections import Counter
from migration import stream, readid, jsontext, digest, KINDS


def check(db):
    result=db.execute("PRAGMA integrity_check").fetchone()[0]
    if result!="ok":
        raise RuntimeError("SQLite integrity check failed")


def materialize(db):
    db.executescript("""
    CREATE INDEX IF NOT EXISTS srckey ON source_rows(kind,source_id,seq);
    CREATE TABLE IF NOT EXISTS originals AS SELECT kind,source_id,min(seq) AS first_seq,count(*) AS copies,count(distinct body) AS versions
      FROM source_rows WHERE source_id IS NOT NULL GROUP BY kind,source_id;
    CREATE UNIQUE INDEX IF NOT EXISTS anchorpoint ON originals(kind,source_id);
    CREATE VIEW IF NOT EXISTS cards_full AS SELECT r.kind,r.source_id,r.body,o.copies,o.versions
      FROM originals o JOIN source_rows r ON o.kind=r.kind AND o.first_seq=r.seq;
    CREATE VIEW IF NOT EXISTS loose_requisites AS SELECT a.kind,a.seq,a.body,
        (SELECT b.source_id FROM source_rows b WHERE b.kind=a.kind AND b.seq<a.seq AND b.source_id IS NOT NULL ORDER BY b.seq DESC LIMIT 1) previous_id
      FROM source_rows a WHERE a.source_id IS NULL;
    CREATE TABLE IF NOT EXISTS details(kind TEXT,seq INTEGER,record INTEGER,body TEXT,PRIMARY KEY(kind,seq));
    CREATE INDEX IF NOT EXISTS byproduct ON details(kind,record);
    CREATE TABLE IF NOT EXISTS goods(kind TEXT,seq INTEGER,parent INTEGER,product TEXT,price TEXT,qty TEXT,source TEXT,PRIMARY KEY(kind,seq));
    CREATE TABLE IF NOT EXISTS roles(company_id INTEGER,contact_id INTEGER,origin TEXT,proof TEXT,
        PRIMARY KEY(company_id,contact_id,origin,proof));
    CREATE INDEX IF NOT EXISTS role_person ON roles(contact_id);
    INSERT OR IGNORE INTO roles SELECT company_id,contact_id,'same_deal',cast(deal_id as text) FROM joint_deal;
    INSERT OR IGNORE INTO roles SELECT company_id,contact_id,'unique_label','company_label' FROM candidates WHERE variants=1 AND company_id IS NOT NULL;
    CREATE VIEW IF NOT EXISTS roster AS SELECT company_id,contact_id,
        MAX(origin='same_deal') from_deal, MAX(origin='unique_label') by_name, MAX(origin='crm_card') crm_card,
        group_concat(DISTINCT CASE WHEN origin='same_deal' THEN proof END) matched_deals
        FROM roles GROUP BY company_id,contact_id;
    CREATE TABLE IF NOT EXISTS captured_fields(kind TEXT,owner INTEGER,col INTEGER,field TEXT,at_time TEXT,content TEXT,
        PRIMARY KEY(kind,owner,col));
    INSERT OR IGNORE INTO captured_fields SELECT kind,id,-1,'Комментарий',NULL,comment FROM items WHERE trim(comment)!='';
    CREATE TABLE IF NOT EXISTS export_files(type TEXT PRIMARY KEY,filename TEXT,hash TEXT,size INTEGER,n_rows INTEGER,n_ids INTEGER);
    INSERT OR IGNORE INTO export_files SELECT kind,filename,sha256,bytes,rows,unique_ids FROM files;
    CREATE TABLE IF NOT EXISTS openings(kind TEXT,object_id INTEGER,origin TEXT,logged_at TEXT,
        PRIMARY KEY(kind,object_id,origin));
    CREATE TABLE IF NOT EXISTS funnel_notes(kind TEXT,object_id INTEGER,note_id TEXT,stamp TEXT,posted_by TEXT,original TEXT,format TEXT,
       source_link TEXT,PRIMARY KEY(kind,object_id,note_id));
    """)
    for kind,idx,dt in [('deal',246,249),('company',117,118)]:
        label=db.execute("SELECT label FROM fields WHERE kind=? AND idx=?",(kind,idx)).fetchone()
        if label and label[0].strip()=='Комментарий из ленты':
            db.execute("""INSERT OR IGNORE INTO captured_fields
            SELECT kind,source_id,?,?,json_extract(body,?),json_extract(body,?) FROM cards_full
            WHERE kind=? AND trim(ifnull(json_extract(body,?),''))!=''""",
                       (idx,label[0],f'$.{dt}',f'$.{idx}',kind,f'$.{idx}'))
    db.commit()


def product_copy(db,folder,kind):
    pp=[p for p in (folder/'detail').glob(kind.upper()+'_*') if not p.is_symlink() and p.suffix.lower() in ('.csv','.xls')]
    if not pp:
        return
    hashes={digest(p):p for p in pp}
    if len(hashes)!=1:
        raise ValueError('Different detail versions for '+kind)
    sha,path=next(iter(hashes.items()))
    rows=stream(path)
    headers=next(rows)
    names=[s.strip() for s in headers]
    idx=names.index('Товар')
    if names[idx:idx+3]!=['Товар','Цена','Количество'] or names[0]!='ID':
        raise ValueError("Unexpected product headers")
    parent=None
    seen=set()
    n=0
    with db:
        typ=kind+'_detail'
        db.execute("DELETE FROM goods WHERE kind=?",(kind,))
        db.execute("DELETE FROM details WHERE kind=?",(kind,))
        db.execute("DELETE FROM fields WHERE kind=?",(typ,))
        db.executemany("INSERT INTO fields VALUES(?,?,?)",((typ,i,l) for i,l in enumerate(headers)))
        for r in rows:
            if not any(r):
                continue
            n+=1
            if len(r)==len(names)-1 and not names[-1]:r.append('')
            if len(r)!=len(headers):
                raise ValueError('Product width '+kind+' '+str(n))
            key=readid(r[0])
            if key:
                parent=key
                seen.add(key)
            body=jsontext({str(i):c for i,c in enumerate(r) if c!=''})
            db.execute("INSERT INTO details VALUES(?,?,?,?)",(kind,n,key,body))
            if any(s.strip() for s in r[idx:idx+3]):
                db.execute("INSERT INTO goods VALUES(?,?,?,?,?,?,?)",
                    (kind,n,parent,*r[idx:idx+3],'direct_id' if key else 'previous_row_check'))
        if not n:
            raise ValueError('Empty product file')
        db.execute("INSERT OR REPLACE INTO export_files VALUES(?,?,?,?,?,?)",(typ,path.name,sha,path.stat().st_size,n,len(seen)))
        print(typ,n,len(seen),db.execute("select count(*) from goods where kind=?",(kind,)).fetchone(),flush=True)


def write_jsonl(path,iterator):
    count=0
    with path.open('w',encoding='utf-8') as f:
        for obj in iterator:
            f.write(jsontext(obj)+'\n')
            count+=1
    return count


def emit(db,folder):
    folder.mkdir(mode=0o700,parents=True,exist_ok=True)
    db.row_factory=sqlite3.Row
    def rows(sql,args=()):
        for v in db.execute(sql,args):
            yield dict(v)
    def emit_cards(k):
        for rec in db.execute('select source_id,body,versions,copies from cards_full where kind=? order by source_id',(k,)):
            yield {'kind':k,'id':rec[0],'fields':json.loads(rec[1]),'versions':rec[2],'raw_rows':rec[3]}
    numbers={}
    for k in KINDS:
        numbers[k]=write_jsonl(folder/(k+'.jsonl'),emit_cards(k))
    for label,sql in {
        'field_map':'select * from fields order by kind,idx',
        'links':'select * from edges order by src,src_id,dst,dst_id',
        'company_people':'select * from roster order by company_id,contact_id',
        'notes_from_fields':'select * from captured_fields order by kind,owner,col',
        'timeline':'select * from funnel_notes order by kind,object_id,stamp,note_id',
        'products':'select * from goods order by kind,seq',
        'source_files':'select * from export_files order by type',
        'review':'select * from review where source_id is null or problem not like "Повтор ID%"',
        'unresolved_links':'select * from dangling',
        'no_id_rows':'select * from loose_requisites',
        'extra_deals':'select * from details where kind="deal" and record is not null and record not in (select id from deals)',
        'extra_leads':'select * from details where kind="lead" and record is not null and record not in (select id from leads)'
        }.items():
        numbers[label]=write_jsonl(folder/(label+'.jsonl'),rows(sql))
    for k in KINDS:
        expected=db.execute('SELECT unique_ids FROM files WHERE kind=?',(k,)).fetchone()[0]
        if expected!=numbers[k]:
            raise ValueError('Invalid count '+k)
    with (folder/'counts.json').open('w',encoding='utf-8') as f:
        json.dump(numbers,f,ensure_ascii=False,indent=2)
    print(numbers)
    return numbers


if __name__=='__main__':
    os.umask(0o077)
    base=Path(sys.argv[1])
    path=base/'snapshot.sqlite3'
    if not path.is_file():
        raise FileNotFoundError(path)
    with sqlite3.connect(path) as db:
        materialize(db)
        for k in ('deal','lead'):
            product_copy(db,base,k)
        check(db)
        emit(db,base/'jsonl')
