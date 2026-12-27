"""Read authorized Bitrix24 CRM records into a local SQLite snapshot."""
import getpass
import json
import os
from pathlib import Path
import re
import sqlite3
import sys
import time
from urllib import error, request

DATA = Path(__file__).resolve().parent / "data"


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def client(url):
    if not re.fullmatch(r"https://[a-zA-Z0-9.-]+/rest/[1-9][0-9]*/[a-zA-Z0-9_-]+/?", url):
        raise ValueError("Нужен базовый HTTPS-адрес входящего вебхука.")
    endpoint = url.rstrip("/") + "/crm.item.list.json"
    opener = request.build_opener(NoRedirect())

    def call(params):
        req = request.Request(endpoint, json.dumps(params).encode(),
                              {"Content-Type": "application/json"})
        for attempt in range(5):
            time.sleep(0.55 if not attempt else 2 ** attempt)
            try:
                with opener.open(req, timeout=40) as response:
                    body = json.load(response)
            except error.HTTPError as exc:
                if exc.code in (429, 500, 502, 503, 504):
                    continue
                raise RuntimeError(f"HTTP {exc.code}. Проверьте адрес и права CRM.") from None
            except (error.URLError, TimeoutError):
                continue
            if body.get("error") == "QUERY_LIMIT_EXCEEDED":
                continue
            if "error" in body:
                raise RuntimeError("Ошибка REST. Проверьте права, тариф и параметры запроса.")
            return body
        raise RuntimeError("Лимит запросов или сбой сети. Повторите позже.")
    return call


def records(call, kind):
    cursor = 0
    while True:
        filters = {">id": cursor}
        if kind == 3:
            filters["=export"] = "Y"
        page = call({"entityTypeId": kind, "select": ["*"], "filter": filters,
                     "order": {"id": "ASC"}, "start": 0})
        items = page["result"]["items"]
        if not isinstance(items, list):
            raise ValueError("Некорректный ответ CRM")
        for item in items:
            key = int(item["id"])
            if key <= cursor:
                raise ValueError("Нарушен порядок ID")
            cursor = key
            if kind == 3 and item.get("export") not in ("Y", True, "1"):
                raise ValueError("Не подтверждено разрешение экспорта")
            yield item
        if not items:
            if page.get("next") or page.get("total"):
                raise ValueError("Пустая страница с продолжением")
            return


def sync(db, call):
    with db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("""CREATE TABLE IF NOT EXISTS clients(
            kind INTEGER, id INTEGER, name TEXT, company_id INTEGER,
            phones TEXT, emails TEXT, updated TEXT, PRIMARY KEY(kind,id))""")
        db.execute("DELETE FROM clients")
        counts = {}
        for kind in (4, 3):
            counts[kind] = 0
            for row in records(call, kind):
                name = row.get("title") if kind == 4 else " ".join(
                    row[k] for k in ("lastName", "name", "secondName") if row.get(k))
                def values(field):
                    return json.dumps([v["value"] for v in row.get("fm") or []
                                       if v["typeId"] == field], ensure_ascii=False)
                db.execute("INSERT INTO clients VALUES(?,?,?,?,?,?,?)",
                           (kind, row["id"], name, row.get("companyId") or None,
                            values("PHONE"), values("EMAIL"), row.get("updatedTime")))
                counts[kind] += 1
        db.execute("""CREATE TABLE IF NOT EXISTS runs(
            finished TEXT, companies INTEGER, contacts INTEGER)""")
        db.execute("INSERT INTO runs VALUES(CURRENT_TIMESTAMP,?,?)", (counts[4], counts[3]))
    return counts


def connect():
    os.umask(0o077)
    DATA.mkdir(mode=0o700, exist_ok=True)
    return sqlite3.connect(DATA / "local.sqlite3")


if __name__ == "__main__":
    try:
        secret = os.environ.get("BITRIX24_WEBHOOK") or getpass.getpass("Вебхук CRM (скрытый ввод) — ")
        result = sync(connect(), client(secret.strip()))
        print(f"Компаний {result[4]}, контактов {result[3]}")
    except RuntimeError as exc:
        sys.exit(str(exc))
    except (Exception, KeyboardInterrupt):
        sys.exit("Снимок не обновлён. Проверьте вебхук, поля ответа и доступ к базе.")
