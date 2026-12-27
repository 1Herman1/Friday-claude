import sqlite3
import unittest
from unittest.mock import Mock
from bitrix import sync, client
from import_csv import load


def page(*items):
    return {"result": {"items": list(items)}}


class Export(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)

    def test_snapshot(self):
        contact = {"id": 2, "export": "Y", "companyId": 1,
                   "fm": [{"typeId": "PHONE", "value": v} for v in ("1", "2")]}
        for _ in range(2):
            api = Mock(side_effect=[page({"id": 1}), page(), page(contact),
                                    page({"id": 7, "export": True}), page()])
            self.assertEqual(sync(self.db, api), {3: 2, 4: 1})
            self.assertEqual(api.call_args_list[3].args[0]["filter"], {">id": 2, "=export": "Y"})
        self.assertEqual(self.db.execute("SELECT count(*) FROM clients").fetchone()[0], 3)
        self.assertEqual(self.db.execute("SELECT phones FROM clients WHERE id=2").fetchone()[0],
                         '["1", "2"]')
        with self.assertRaises(RuntimeError):
            sync(self.db, Mock(side_effect=[page(), RuntimeError()]))
        self.assertEqual(self.db.execute("SELECT count(*) FROM clients").fetchone()[0], 3)

    def test_excluded(self):
        with self.assertRaises(ValueError):
            sync(self.db, Mock(side_effect=[page(), page({"id": 1, "export": "N"})]))

    def test_repeated_page(self):
        with self.assertRaises(ValueError):
            sync(self.db, Mock(return_value=page({"id": 1})))

    def test_https(self):
        with self.assertRaises(ValueError):
            client("http://example.org/rest/1/test/")

    def test_csv(self):
        for encoding in ("utf-8-sig", "cp1251"):
            load(self.db, "contacts", 'ID;Имя\n1;"А;Б"'.encode(encoding))
        with self.assertRaises(ValueError):
            load(self.db, "contacts", b"ID,Name\n2,Test\nX,Bad")
        rows = self.db.execute("SELECT fields FROM imported").fetchall()
        self.assertEqual(rows, [('{"ID": "1", "Имя": "А;Б"}',)])


if __name__ == "__main__":
    unittest.main()
