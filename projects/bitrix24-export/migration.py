"""Import untouched CRM exports into a private, independently checkable snapshot."""
import csv
import hashlib
from html import unescape
import json
import os
from pathlib import Path
import re
import sqlite3
import sys
import tempfile
from collections import Counter
import unicodedata

DATA = Path(__file__).resolve().parent / "data" / "migration"
KINDS = ('company','contact','deal','lead')
END_ROW = re.compile(r'</tr\s*>', re.I)
TD = re.compile(r'<td\b[^>]*>(.*?)</td\s*>',re.S|re.I)
TH = re.compile(r'<th\b[^>]*>(.*?)</th\s*>',re.S|re.I)
TAGS = re.compile(r'<[a-zA-Z/][^<>]*>')
BR = re.compile(r'<br\s*/?>',re.I)
csv.field_size_limit(128*1024*1024)


def decode_cell(s):
    if '<' in s:
        s = TAGS.sub('',BR.sub('\n',s))
    return unescape(s) if '&' in s else s


def stream(path):
    with path.open('rb') as binary:
        prefix=binary.read(2048)
    if prefix.startswith((b'\xd0\xcf',b'PK')):
        raise ValueError('Нужен CSV или штатный табличный HTML-файл Битрикс24')
    if prefix.startswith(b'\xef\xbb\xbf'):
        codec='utf-8-sig'
    else:
        import codecs
        try:
            codecs.getincrementaldecoder('utf-8')().decode(prefix,final=False)
            codec='utf-8'
        except UnicodeDecodeError:
            codec='cp1251'
    with path.open('r',encoding=codec,newline='') as f:
        if b'<table' not in prefix.lower():
            header=f.readline()
            sep=max([';',',','\t'],key=header.count)
            f.seek(0)
            yield from csv.reader(f,delimiter=sep,strict=True)
            return
        buffer=''
        headers=False
        while True:
            block=f.read(1024*1024)
            if not block:
                break
            buffer+=block
            while True:
                m=END_ROW.search(buffer)
                if m is None:
                    break
                row,buffer=buffer[:m.start()],buffer[m.end():]
                if '<thead' in row.lower():
                    row=re.split(r'<thead\b[^>]*>',row,flags=re.I)[-1]
                row=re.split(r'<tr\b[^>]*>',row,flags=re.I)[-1]
                if TH.search(row):
                    if headers:
                        raise ValueError('Повтор заголовка таблицы')
                    yield [decode_cell(v) for v in TH.findall(row)]
                    headers=True
                elif TD.search(row):
                    if not headers:
                        raise ValueError('Нет заголовка таблицы')
                    yield [decode_cell(v) for v in TD.findall(row)]
                elif row.strip():
                    raise ValueError('Нестандартная строка')
        if not headers or not re.search(r'</table\s*>',buffer,re.I) or '<td' in buffer.lower():
            raise ValueError('Файл неполный или нарушена структура')


def readid(s):
    v=str(s).strip()
    if not v.isdecimal() or not (0<int(v)<2**63):
        return None
    return int(v)


def normal(s):
    return ' '.join(unicodedata.normalize('NFKC', s).casefold().split())


def jsontext(d):
    return json.dumps(d,ensure_ascii=False,separators=(',',':'))


def digest(path):
    sha=hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):
            sha.update(chunk)
    return sha.hexdigest()


def init(db):
    db.executescript("""
      CREATE TABLE files(kind TEXT PRIMARY KEY,filename TEXT,bytes INTEGER,sha256 TEXT,fields INTEGER,rows INTEGER,unique_ids INTEGER);
      CREATE TABLE fields(kind TEXT,idx INTEGER,label TEXT,PRIMARY KEY(kind,idx));
      CREATE TABLE source_rows(kind TEXT,seq INTEGER,source_id INTEGER,body TEXT,PRIMARY KEY(kind,seq));
      CREATE TABLE items(kind TEXT,id INTEGER,title TEXT,owner TEXT,created TEXT,comment TEXT,PRIMARY KEY(kind,id));
      CREATE TABLE companies(id INTEGER PRIMARY KEY,name TEXT,norm TEXT,inn TEXT);
      CREATE INDEX firm_names ON companies(norm);
      CREATE TABLE contacts(id INTEGER PRIMARY KEY,full_name TEXT,job TEXT,company_label TEXT,norm TEXT,phones TEXT,emails TEXT);
      CREATE TABLE deals(id INTEGER PRIMARY KEY,funnel TEXT,stage TEXT,closed TEXT,company_label TEXT,contact_label TEXT,amount TEXT,currency TEXT);
      CREATE TABLE leads(id INTEGER PRIMARY KEY,stage TEXT,source TEXT,company_label TEXT,phones TEXT,emails TEXT);
      CREATE TABLE edges(src TEXT,src_id INTEGER,dst TEXT,dst_id INTEGER,evidence TEXT,PRIMARY KEY(src,src_id,dst,dst_id,evidence));
      CREATE INDEX reverse_links ON edges(dst,dst_id);
      CREATE TABLE review(kind TEXT,source_id INTEGER,seq INTEGER,problem TEXT);
      CREATE TABLE notes(kind TEXT,owner_id INTEGER,event_id TEXT,stamp TEXT,author TEXT,body TEXT,origin TEXT,
        PRIMARY KEY(kind,owner_id,event_id,origin));
      CREATE TABLE coverage(kind TEXT,owner_id INTEGER,status TEXT,visible INTEGER,PRIMARY KEY(kind,owner_id));
      CREATE VIEW dangling AS SELECT e.* FROM edges e LEFT JOIN items i ON i.kind=e.dst AND i.id=e.dst_id WHERE i.id IS NULL;
      CREATE VIEW company_contacts AS SELECT DISTINCT dst_id company_id,src_id contact_id,evidence FROM edges
       WHERE src='contact' AND dst='company';
      CREATE VIEW contact_deals AS SELECT DISTINCT dst_id contact_id,src_id deal_id FROM edges WHERE src='deal' AND dst='contact';
    """)


def ingest(db,kind,path):
    seq=0
    source=stream(path)
    headers=next(source)
    if headers[0].strip().upper()!='ID':
        raise ValueError('Требуется исходный ID')
    h=[s.strip() for s in headers]
    cols={s:h.index(s) for s in set(h)}
    db.executemany('INSERT INTO fields VALUES(?,?,?)',((kind,i,s) for i,s in enumerate(headers)))
    by_id=set()
    tel=[i for i,k in enumerate(h) if 'телефон' in k.lower() and ':' not in k and i<32]
    mail=[i for i,k in enumerate(h) if 'e-mail' in k.lower() and i<32]
    req=[i for i,k in enumerate(h) if k.endswith(': ИНН') or k=='ИНН']
    def issue(note):
        db.execute('INSERT INTO review VALUES(?,?,?,?)',(kind,rid,seq,note))
    for row in source:
        if not row or not any(row):
            continue
        seq+=1
        rid=readid(row[0])
        if len(row)!=len(headers):
            if len(row)==len(headers)-1 and not h[-1]:
                row.append('')
            else:
                issue('Ширина строки отличается от заголовка')
        db.execute('INSERT INTO source_rows VALUES(?,?,?,?)',(kind,seq,rid,jsontext({str(i):s for i,s in enumerate(row) if s!=''})))
        if not rid:
            issue('Строка без числового ID')
            continue
        def get(field):
            i=cols.get(field)
            return row[i].strip() if i is not None and i<len(row) else ''
        def values(idx):
            return jsontext(list(dict.fromkeys(row[i].strip() for i in idx if i<len(row) and row[i].strip())))
        def edge(entity, key, why):
            if key:
                db.execute('INSERT OR IGNORE INTO edges VALUES(?,?,?,?,?)',(kind,rid,entity,key,why))
        if kind=='deal':
            for field,target in [('Компания: ID','company'),('Контакт: ID','contact')]:
                if get(field) and not readid(get(field)) and get(field)!='0':
                    issue('Проверить значение '+field)
                edge(target,readid(get(field)),field)
            if get('Контакт') and not readid(get('Контакт: ID')):
                issue('Контакт сделки без отдельного ID')
            if get('Компания') and not readid(get('Компания: ID')):
                issue('Компания сделки без отдельного ID')
        if rid in by_id:
            issue('Повтор ID в файле. Сохранены все строки.')
            continue
        by_id.add(rid)
        title={'deal':get('Название сделки'),'lead':get('Название лида'),'company':get('Название компании'),
               'contact':' '.join(x for x in (get('Фамилия'),get('Имя'),get('Отчество')) if x)}[kind]
        db.execute('INSERT INTO items VALUES(?,?,?,?,?,?)',(kind,rid,title,get('Ответственный'),get('Дата создания'),get('Комментарий')))
        if kind=='company':
            db.execute('INSERT INTO companies VALUES(?,?,?,?)',(rid,title,normal(title),values(req)))
        if kind=='contact':
            db.execute('INSERT INTO contacts VALUES(?,?,?,?,?,?,?)',(rid,title,get('Должность'),get('Компания'),normal(get('Компания')),values(tel),values(mail)))
        if kind=='deal':
            db.execute('INSERT INTO deals VALUES(?,?,?,?,?,?,?,?)',(rid,get('Воронка'),get('Стадия сделки'),get('Сделка закрыта'),get('Компания'),get('Контакт'),get('Сумма'),get('Валюта')))
        if kind=='lead':
            db.execute('INSERT INTO leads VALUES(?,?,?,?,?,?)',(rid,get('Стадия'),get('Источник'),get('Название компании'),values(tel),values(mail)))
    if not seq or not by_id:
        raise ValueError('Нет записей '+kind)
    db.execute('INSERT INTO files VALUES(?,?,?,?,?,?,?)',(kind,path.name,path.stat().st_size,digest(path),len(headers),seq,len(by_id)))
    print(kind,'rows',seq,'IDs',len(by_id),'columns',len(h),flush=True)


def finish(db):
    db.executescript("""
    CREATE VIEW joint_deal AS SELECT DISTINCT a.src_id deal_id,a.dst_id company_id,b.dst_id contact_id
      FROM edges a JOIN edges b ON a.src=b.src AND a.src_id=b.src_id
      WHERE a.src='deal' AND a.dst='company' AND b.dst='contact'
      AND (SELECT count(DISTINCT dst_id) FROM edges e WHERE e.src='deal' AND e.src_id=a.src_id AND e.dst='company')=1;
    CREATE TABLE candidates AS SELECT c.id contact_id,min(m.id) company_id,count(*) variants
       FROM contacts c JOIN companies m ON c.norm=m.norm WHERE c.norm!='' GROUP BY c.id;
    UPDATE candidates SET company_id=NULL WHERE variants>1;
    CREATE VIEW transfer_check AS SELECT f.kind,f.rows,f.unique_ids,f.fields,
      (SELECT count(*) FROM source_rows r WHERE r.kind=f.kind) source_count,
      (SELECT count(*) FROM items j WHERE j.kind=f.kind AND j.comment!='') main_comments,
      (SELECT count(*) FROM coverage g WHERE g.kind=f.kind) notes_checked
      FROM files f;
    """)
    assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
    assert db.execute('SELECT count(*) FROM transfer_check WHERE rows!=source_count').fetchone()[0]==0


def main(base=DATA):
    os.umask(0o077)
    base=Path(base)
    files={}
    for entity in KINDS:
        matches=[p for p in (base/'source').glob(entity.upper()+'_*') if p.suffix.lower() in ('.csv','.xls') and not p.is_symlink()]
        if len(matches)!=1:
            raise ValueError("Нужен один исходный файл "+entity)
        files[entity]=matches[0]
    target=base/'snapshot.sqlite3'
    if target.exists():
        raise FileExistsError('Для новой версии используйте отдельную папку снимка')
    tmp=tempfile.NamedTemporaryFile(dir=base,delete=False,suffix='.part')
    tmp.close()
    with sqlite3.connect(tmp.name) as db:
        init(db)
        for k,p in files.items():
            with db:
                ingest(db,k,p)
        finish(db)
        print(db.execute("SELECT * FROM transfer_check").fetchall())
    db.close()
    os.link(tmp.name,target)
    Path(tmp.name).unlink()


if __name__=='__main__':
    main(Path(sys.argv[1]) if len(sys.argv)>1 else DATA)
