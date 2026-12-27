"""Build a local, validated SQLite registry from CRM JSONL files."""
import argparse
import json
import os
import sqlite3
import tempfile
from pathlib import Path

ENTITIES = {
    'companies': 'Компании', 'contacts': 'Контакты',
    'deals': 'Сделки', 'leads': 'Лиды',
}
EDGES = {
    'deal_company': ('Компания-в-сделке', 'deal_id', 'companies', 'company_id'),
    'deal_contact': ('Участники-сделок', 'deal_id', 'contacts', 'contact_id'),
    'company_contact': ('Связи-компаний', 'company_id', 'contacts', 'contact_id'),
    'roles': ('Роли-сделок', 'deal_id', 'contacts', 'contact_id'),
}


def records(folder, name):
    with (folder / (name + '.jsonl')).open(encoding='utf-8') as stream:
        for line in stream:
            yield json.loads(line), line.rstrip('\n')


def populate(db, folder):
    db.execute('PRAGMA foreign_keys=ON')
    for table, file in ENTITIES.items():
        db.execute(f'CREATE TABLE {table}(id INTEGER PRIMARY KEY, label TEXT, payload TEXT NOT NULL)')
        db.executemany(f'INSERT INTO {table} VALUES (?,?,?)',
                       ((r['id'], r.get('title', r.get('name')), line)
                        for r, line in records(folder, file)))
        db.execute(f'CREATE INDEX {table}_label ON {table}(label)')
    for table, (file, first, parent, second) in EDGES.items():
        source = 'companies' if first == 'company_id' else 'deals'
        db.execute(f"""CREATE TABLE {table}(
            {first} INTEGER NOT NULL REFERENCES {source}(id),
            {second} INTEGER NOT NULL REFERENCES {parent}(id),
            verified INTEGER NOT NULL, payload TEXT NOT NULL,
            PRIMARY KEY({first},{second}))""")
        db.executemany(f'INSERT INTO {table} VALUES (?,?,?,?)',
                       ((r[first], r[second], int(r.get('verified', True)), line)
                        for r, line in records(folder, file)))
        db.execute(f'CREATE INDEX {table}_reverse ON {table}({second})')
    db.execute('CREATE TABLE timeline_review(deal_id INTEGER PRIMARY KEY REFERENCES deals(id), inspected INTEGER, payload TEXT)')
    db.executemany('INSERT INTO timeline_review VALUES (?,?,?)',
                   ((r['id'], int(r['first_pass']), line)
                    for r, line in records(folder, 'Проверка-лент')))
    db.execute("""CREATE TABLE notes(kind TEXT, entity_id INTEGER, day TEXT,
               author TEXT, body TEXT, summary TEXT, source TEXT, payload TEXT)""")
    for table in ENTITIES:
        kind = table[:-1] if table != 'companies' else 'company'
        db.executemany('INSERT INTO notes VALUES (?,?,?,?,?,?,?,?)',
                       ((kind, r[kind+'_id'], r.get('date_iso'), r['author'], r['text'],
                         r['summary'], r['source'], line)
                        for r, line in records(folder, 'Комментарии-'+kind)))
        if db.execute(f"""SELECT 1 FROM notes n LEFT JOIN {table} t ON t.id=n.entity_id
                      WHERE kind=? AND t.id IS NULL LIMIT 1""", (kind,)).fetchone():
            raise ValueError(f'Unresolved {kind} comment')
    db.execute('CREATE INDEX by_entity ON notes(kind, entity_id, day)')
    db.execute("""CREATE VIEW customers AS SELECT id,label,payload FROM deals
               WHERE json_extract(payload,'$.hr')=0""")
    db.execute("""CREATE VIEW pending_timelines AS SELECT d.id,d.label,r.inspected
               FROM customers d JOIN timeline_review r ON r.deal_id=d.id
               WHERE json_extract(d.payload,'$.timeline_complete') IS NOT 1""")
    db.execute("""CREATE VIEW company_contacts AS SELECT company_id,contact_id
               FROM company_contact WHERE verified=1""")
    if db.execute('SELECT id FROM deals EXCEPT SELECT deal_id FROM timeline_review').fetchone():
        raise ValueError('Missing review rows')
    for table, key in [('deal_contact','contacts'), ('deal_company','company_ids')]:
        col = EDGES[table][3]
        nested = f"SELECT d.id,e.value FROM deals d,json_each(d.payload,'$.{key}') e"
        links = f'SELECT deal_id,{col} FROM {table}'
        for parts in [(nested,links), (links,nested)]:
            if db.execute(' EXCEPT '.join(parts)).fetchone():
                raise ValueError(f'Inconsistent {table}')
    if db.execute("""SELECT deal_id,contact_id FROM roles
                  EXCEPT SELECT deal_id,contact_id FROM deal_contact""").fetchone():
        raise ValueError('Role without a deal participant')
    if db.execute("""SELECT 1 FROM deals d WHERE json_extract(payload,'$.note_count') !=
                  (SELECT count(*) FROM notes WHERE kind='deal' AND entity_id=d.id) LIMIT 1""").fetchone():
        raise ValueError('Inconsistent deal note totals')
    if db.execute('PRAGMA integrity_check').fetchall() != [('ok',)]:
        raise ValueError('Invalid registry')


def build(folder):
    with tempfile.NamedTemporaryFile(dir=folder, delete=False) as handle:
        temp = Path(handle.name)
    db = sqlite3.connect(temp)
    try:
        with db:
            populate(db, folder)
        db.close()
        os.replace(temp, folder / 'CRM.sqlite3')
    finally:
        db.close()
        temp.unlink(missing_ok=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    build(parser.parse_args().folder)
