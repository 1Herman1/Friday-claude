"""Read the two configured pipelines and retain each accessible comment by ID."""
import getpass
import json
import os
from pathlib import Path
import re
import sqlite3
import sys
import time
from urllib import error, request

from bitrix import DATA, NoRedirect

METHODS = {"crm.item.list", "crm.timeline.comment.list", "crm.status.list",
           "crm.category.list"}


def reader(url):
    m = re.fullmatch(r"https://([a-z0-9.-]+)/rest/[1-9][0-9]*/[a-zA-Z0-9_-]+/?", url)
    if not m:
        raise ValueError("Нужен базовый URL входящего вебхука CRM")
    host = m[1]
    opener = request.build_opener(NoRedirect())
    last = 0.0

    def call(method, params):
        nonlocal last
        if method not in METHODS:
            raise ValueError("Неизвестный метод")
        req = request.Request(url.rstrip("/") + "/" + method + ".json",
                              json.dumps(params).encode("utf-8"),
                              {"Content-Type": "application/json"})
        for attempt in range(6):
            time.sleep(max(0, last + 0.56 - time.monotonic()) if not attempt else 2**attempt)
            last = time.monotonic()
            try:
                with opener.open(req, timeout=60) as response:
                    body = json.load(response)
            except error.HTTPError as exc:
                if exc.code in (429, 500, 502, 503, 504):
                    continue
                raise RuntimeError(f"{method} HTTP {exc.code}") from None
            except (error.URLError, TimeoutError):
                continue
            if body.get("error") in ("QUERY_LIMIT_EXCEEDED", "OPERATION_TIME_LIMIT"):
                continue
            if body.get("error") or "result" not in body:
                raise RuntimeError("Ошибка запроса " + method)
            return body
        raise RuntimeError("Сеть или лимит при вызове " + method)
    return host, call


def pages(call, method, params):
    offset = 0
    count = 0
    seen = set()
    while True:
        reply = call(method, dict(params, start=offset))
        result = reply["result"]
        rows = result["items"] if isinstance(result, dict) else result
        if not isinstance(rows, list):
            raise ValueError("Ожидался список")
        for r in rows:
            key = int(r.get("ID", r.get("id")))
            if key in seen:
                raise ValueError("Повтор записи между страницами. Запустите ещё раз.")
            seen.add(key)
            count += 1
            yield r
        nxt = reply.get("next")
        if nxt is None:
            if "total" in reply and int(reply["total"]) != count:
                raise ValueError("Число записей изменилось во время чтения. Повторите запуск.")
            return
        if not rows or int(nxt) <= offset:
            raise ValueError("Некорректное продолжение страницы")
        offset = int(nxt)


def load_history(call, deal_id):
    return list(pages(call, "crm.timeline.comment.list", {
        "filter": {"ENTITY_ID": deal_id, "ENTITY_TYPE": "deal"},
        "order": {"ID": "ASC"},
        "select": ["ID", "CREATED", "COMMENT", "ENTITY_TYPE", "ENTITY_ID", "AUTHOR_ID"],
    }))


def checkpoint(db, call, row, refresh=False):
    key = int(row["id"])
    stamp = row["updatedTime"] or ""
    cached = db.execute("SELECT changed FROM history_status WHERE deal=?", (key,)).fetchone()
    if not refresh and cached and stamp and stamp == cached[0]:
        return
    history = load_history(call, key)
    with db:
        db.execute("DELETE FROM discussion WHERE deal=?", (key,))
        for entry in history:
            if int(entry["ENTITY_ID"]) != key or entry["ENTITY_TYPE"].lower() != "deal":
                raise ValueError("Комментарий относится к другой карточке")
            db.execute("INSERT INTO discussion VALUES(?,?,?,?,?)",
                       (key, int(entry["ID"]), entry["CREATED"], entry.get("AUTHOR_ID"),
                        entry["COMMENT"]))
        db.execute("INSERT OR REPLACE INTO history_status VALUES(?,?,?,CURRENT_TIMESTAMP)",
                   (key, stamp, len(history)))


def setup(db, host):
    db.executescript("""
        CREATE TABLE IF NOT EXISTS portal(id INTEGER PRIMARY KEY CHECK(id=1), domain TEXT);
        CREATE TABLE IF NOT EXISTS discussion(
            deal INTEGER, id INTEGER, created TEXT, author INTEGER, body TEXT, PRIMARY KEY(deal,id));
        CREATE TABLE IF NOT EXISTS history_status(
            deal INTEGER PRIMARY KEY, changed TEXT, count INTEGER, checked TEXT);
        CREATE TABLE IF NOT EXISTS sales(
            id INTEGER PRIMARY KEY, funnel TEXT, stage TEXT, title TEXT, company INTEGER,
            main_comment TEXT, changed TEXT);
        CREATE TABLE IF NOT EXISTS members(deal INTEGER, person INTEGER, PRIMARY KEY(deal,person));
        CREATE TABLE IF NOT EXISTS address_book(
            id INTEGER PRIMARY KEY, name TEXT, job TEXT, phones TEXT, emails TEXT);
        CREATE TABLE IF NOT EXISTS firms(id INTEGER PRIMARY KEY, title TEXT);
    """)
    with db:
        db.execute("INSERT OR IGNORE INTO portal VALUES(1,?)", (host,))
        if db.execute("SELECT domain FROM portal").fetchone()[0] != host:
            raise ValueError("Снимок привязан к другому порталу")


def chunks(ids):
    ordered = sorted(ids)
    for i in range(0, len(ordered), 50):
        yield ordered[i:i+50]


def cards(call, kind, ids):
    select = ["id", "title"] if kind == 4 else [
        "id", "name", "lastName", "secondName", "post", "fm", "export"]
    for part in chunks(ids):
        filters = {"@id": part}
        if kind == 3:
            filters["=export"] = "Y"
        for obj in pages(call, "crm.item.list", {"entityTypeId": kind, "select": select,
                                                "filter": filters, "order": {"id": "ASC"}}):
            if int(obj["id"]) not in part:
                raise ValueError("Портал не применил фильтр по ID")
            if kind == 3 and obj.get("export") not in ("Y", True, "1"):
                raise ValueError("Не подтверждён экспорт контакта")
            yield obj


def snapshot(db, host, call, names, refresh=False):
    setup(db, host)
    pipes = call("crm.category.list", {"entityTypeId": 2})["result"]["categories"]
    selected = {int(p["id"]): p["name"] for p in pipes if p["name"] in names}
    if set(selected.values()) != set(names) or len(selected) != 2:
        raise ValueError("Проверьте точные названия обеих воронок")
    deals, links, firm_ids = {}, set(), set()
    for category, name in selected.items():
        stages = call("crm.status.list", {"filter": {"ENTITY_ID":
            f"DEAL_STAGE_{category}" if category else "DEAL_STAGE"}})["result"]
        labels = {s["STATUS_ID"]: s["NAME"] for s in stages}
        params = {"entityTypeId": 2,
                  "select": ["id", "title", "categoryId", "stageId", "stageSemanticId",
                             "comments", "contactIds", "contactId", "companyId", "updatedTime"],
                  "filter": {"=categoryId": category, "=stageSemanticId": "P"},
                  "order": {"id": "ASC"}}
        for item in pages(call, "crm.item.list", params):
            key = int(item["id"])
            if int(item["categoryId"]) != category or item["stageSemanticId"] != "P" or key in deals:
                raise ValueError("Ошибка фильтра или сделка сменила воронку во время чтения")
            comp = int(item.get("companyId") or 0) or None
            if comp:
                firm_ids.add(comp)
            if not isinstance(item.get("contactIds"), list) or "comments" not in item:
                raise ValueError("Список связей contactIds недоступен")
            for cid in list(item["contactIds"] or []) + [item.get("contactId")]:
                if int(cid or 0) > 0:
                    links.add((key, int(cid)))
            deals[key] = (key, name, labels.get(item["stageId"], item["stageId"]), item["title"],
                          comp, item.get("comments") or "", item["updatedTime"] or "")
    if not deals:
        raise ValueError("Пустая выборка. Предыдущий снимок сохранён.")
    print("Сделки", len(deals), "связи", len(links), flush=True)
    contacts = []
    for c in cards(call, 3, {person for _, person in links}):
        name = " ".join(c[k] for k in ("lastName","name","secondName") if c.get(k))
        def multi(kind):
            return json.dumps(list(dict.fromkeys(f["value"] for f in c.get("fm") or []
                                                 if f["typeId"] == kind and f["value"])),
                              ensure_ascii=False)
        contacts.append((c["id"], name, c.get("post"), multi("PHONE"), multi("EMAIL")))
    firms = [(c["id"],c["title"]) for c in cards(call, 4, firm_ids)]
    for num, (key, *row) in enumerate(deals.values(), 1):
        checkpoint(db, call, {"id":key,"updatedTime":row[-1]}, refresh)
        if num % 50 == 0:
            print("Лента", num, "/", len(deals), flush=True)
    with db:
        for table in ["members","sales","address_book","firms"]:
            db.execute("DELETE FROM "+table)
        db.executemany("INSERT INTO sales VALUES(?,?,?,?,?,?,?)", deals.values())
        db.executemany("INSERT INTO members VALUES(?,?)", links)
        db.executemany("INSERT INTO address_book VALUES(?,?,?,?,?)",contacts)
        db.executemany("INSERT INTO firms VALUES(?,?)",firms)
        db.execute("DELETE FROM history_status WHERE deal NOT IN (SELECT id FROM sales)")
        db.execute("DELETE FROM discussion WHERE deal NOT IN (SELECT id FROM sales)")
    return len(deals),len(contacts),db.execute("SELECT count(*) FROM discussion").fetchone()[0]


if __name__ == "__main__":
    os.umask(0o077)
    DATA.mkdir(mode=0o700,exist_ok=True)
    try:
        secret = os.environ.get("BITRIX24_WEBHOOK") or getpass.getpass("Вебхук CRM — ")
        domain, api = reader(secret.strip())
        names = sys.argv[1:3]
        if len(names)!=2 or len(set(names)) != 2 or set(sys.argv[3:]) - {"--refresh"}:
            sys.exit('python3 sales.py "Первая воронка" "Вторая воронка" [--refresh]')
        with sqlite3.connect(DATA/"sales.sqlite3") as db:
            stats = snapshot(db,domain,api,names,"--refresh" in sys.argv)
            print("Сделок %d, доступных контактов %d, комментариев %d" % stats)
    except (RuntimeError, ValueError) as exc:
        sys.exit(str(exc) if type(exc) is RuntimeError else "Проверьте фильтры, права и поля REST. Повторите запуск.")
    except (Exception, KeyboardInterrupt):
        sys.exit("Обработка прервана. Сохранены проверенные страницы завершённых сделок.")
