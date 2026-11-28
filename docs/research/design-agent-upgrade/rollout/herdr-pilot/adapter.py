"""Bounded offline ledger; Herdr transport is intentionally not implemented.

The only side effect is an event inside the same SQLite transaction. This
provides no exactly-once guarantee for external commands or artifacts.
The caller owns the private ledger directory and immutable input revision.
"""
import json
import os
import re
import sqlite3
import sys


def deliver(path, job, revision, outcome='done'):
    if not re.fullmatch(r'[a-z0-9][a-z0-9_-]{0,31}', job):
        raise ValueError('invalid job_id')
    if not re.fullmatch(r'[a-f0-9]{64}', revision):
        raise ValueError('invalid revision: expected lowercase SHA-256')
    if outcome not in {'done', 'error', 'blocked', 'cancelled', 'unknown'}:
        raise ValueError('invalid fixture outcome')
    try:
        fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        pass  # Existing ledger belongs to the trusted caller's private prefix.
    else:
        os.close(fd)
    db = sqlite3.connect(path, timeout=5, isolation_level=None)
    try:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE IF NOT EXISTS jobs (job TEXT PRIMARY KEY, revision TEXT NOT NULL, state TEXT NOT NULL, attempts INTEGER NOT NULL, deliveries INTEGER NOT NULL)')
        db.execute('CREATE TABLE IF NOT EXISTS effects (job TEXT PRIMARY KEY, revision TEXT NOT NULL, event TEXT NOT NULL)')
        row = db.execute('SELECT revision,state,attempts,deliveries FROM jobs WHERE job=?', (job,)).fetchone()
        if row is None:
            db.execute('INSERT INTO jobs VALUES (?,?,?,?,?)', (job, revision, outcome, 1, 1))
            if outcome == 'done':
                db.execute('INSERT INTO effects VALUES (?,?,?)', (job, revision, 'fixture-completed'))
        else:
            if row[0] != revision:
                raise ValueError('revision conflict: no replay permitted')
            db.execute('UPDATE jobs SET deliveries=deliveries+1 WHERE job=?', (job,))
        row = db.execute('SELECT revision,state,attempts,deliveries FROM jobs WHERE job=?', (job,)).fetchone()
        db.execute('COMMIT')
        return dict(zip(('revision', 'state', 'attempts', 'deliveries'), row), job_id=job)
    except BaseException:
        if db.in_transaction:
            db.execute('ROLLBACK')
        raise
    finally:
        db.close()


if __name__ == '__main__':
    print(json.dumps(deliver(*sys.argv[1:])))
