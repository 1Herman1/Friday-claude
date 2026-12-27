"""Import a native CRM export, preserving localized column names."""
import argparse
import csv
import io
import json
from pathlib import Path
from bitrix import connect


def load(db, kind, raw):
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("cp1251")
    header = text.splitlines()[0]
    reader = csv.reader(io.StringIO(text, newline=""),
                        delimiter=csv.Sniffer().sniff(header, ";,\t").delimiter, strict=True)
    fields = [s.strip() for s in next(reader)]
    if len(set(fields)) != len(fields) or "" in fields:
        raise ValueError("Нужны уникальные непустые имена колонок")
    pos = next(i for i, field in enumerate(fields) if field.upper() == "ID")
    count = 0
    with db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("""CREATE TABLE IF NOT EXISTS imported(
            kind TEXT, id INTEGER, fields TEXT, imported_at TEXT,
            PRIMARY KEY(kind,id))""")
        for row in reader:
            if not row:
                continue
            if len(row) != len(fields) or not row[pos].strip().isdecimal():
                raise ValueError("Проверьте структуру CSV")
            db.execute("INSERT OR REPLACE INTO imported VALUES(?,?,?,CURRENT_TIMESTAMP)",
                       (kind, int(row[pos]), json.dumps(dict(zip(fields, row)), ensure_ascii=False)))
            count += 1
        if not count:
            raise ValueError("Нет записей")
    return count


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("kind", choices=["contacts", "companies"])
    parser.add_argument("file", type=Path)
    args = parser.parse_args()
    try:
        print("Обработано строк", load(connect(), args.kind, args.file.read_bytes()))
    except Exception:
        parser.exit(1, "Ошибка импорта. Проверьте файл, заголовки и колонку ID.\n")
