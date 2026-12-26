#!/usr/bin/env python3
"""Validate actual psql JSON readback; never create or repair migration history."""
import json
import sys
from pathlib import Path


def validate(rows, expected):
    if len(rows) != len(expected):
        raise ValueError('history count differs')
    if [r['migration_name'] for r in rows] != [m['name'] for m in expected]:
        raise ValueError('history names/order differ')
    ids = set()
    for row, migration in zip(rows, expected):
        if row['checksum'] != migration['sha256']:
            raise ValueError('history checksum differs')
        if not row['id'] or row['id'] in ids:
            raise ValueError('history id missing/duplicate')
        ids.add(row['id'])
        if not row['started_at'] or not row['finished_at']:
            raise ValueError('history incomplete')
        if row['finished_at'] < row['started_at']:
            raise ValueError('history invalid timestamps')
        if row['rolled_back_at'] is not None or row['applied_steps_count'] != 1:
            raise ValueError('history rolled back/failed steps')
        if row['logs'] not in (None, ''):
            raise ValueError('history failure logs')


def compare(actual, previous, prefix=False):
    if (actual[:24] if prefix else actual) != previous:
        raise ValueError('baseline history changed' if prefix else 'readback changed')


def main():
    root = Path(__file__).resolve().parent
    mode, source, *rest = sys.argv[1:]
    rows = json.loads(Path(source).read_text())
    if mode == 'history':
        count = int(rest[0])
        if count not in (24, 25):
            raise ValueError('unexpected migration count')
        validate(rows, json.loads((root/'expected.json').read_text())[:count])
    elif mode == 'same':
        compare(rows, json.loads(Path(rest[0]).read_text()))
    elif mode == 'prefix':
        compare(rows, json.loads(Path(rest[0]).read_text()), prefix=True)
    else:
        raise ValueError('unknown assertion')
    print('PASS', mode, Path(source).name)


if __name__ == '__main__':
    main()
