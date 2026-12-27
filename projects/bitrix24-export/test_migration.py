import json
from pathlib import Path
import sqlite3
import tempfile
import unittest

import migration
import package_migration


class MigrationTest(unittest.TestCase):
    def test_native_snapshot(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / 'source'
            source.mkdir()
            (source/'COMPANY_test.xls').write_text(
                '<table><tr><th>ID</th><th>Название компании</th></tr>'
                '<tr><td>1</td><td>А &amp; Б</td></tr></table>', encoding='utf-8')
            (source/'CONTACT_test.csv').write_text(
                'ID;Имя;Компания;Комментарий\n2;Тест;А & Б;"строка 1\nстрока 2"\n',
                encoding='cp1251')
            (source/'DEAL_test.csv').write_text(
                'ID;Контакт: ID;Компания: ID;Код;Код\n3;2;1;A;B\n',
                encoding='utf-8-sig')
            (source/'LEAD_test.csv').write_text('ID;Название лида\n4;Тест\n4;Тест\n',
                                               encoding='utf-8')
            migration.main(root)
            with self.assertRaises(FileExistsError):
                migration.main(root)
            with sqlite3.connect(root / 'snapshot.sqlite3') as db:
                package_migration.materialize(db)
                package_migration.check(db)
                counts = package_migration.emit(db, root/'jsonl')
                self.assertEqual(counts['links'], 2)
                self.assertEqual(counts['lead'], 1)
                self.assertEqual(counts['company_people'], 1)
                self.assertEqual(counts['notes_from_fields'], 1)
                card = json.loads((root/'jsonl'/'deal.jsonl').read_text())
                self.assertEqual(card['fields']['3'], 'A')
                self.assertEqual(card['fields']['4'], 'B')
                self.assertEqual(db.execute('SELECT name FROM companies').fetchone()[0], 'А & Б')

    def test_truncated_table(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp)/'broken.xls'
            source.write_text('<table><tr><th>ID</th></tr><tr><td>3</td>')
            with self.assertRaises(ValueError):
                list(migration.stream(source))
