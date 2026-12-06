"""UNARMED offline contract v1 for audited Herdr 0.1.23.

Input reports are synthetic, not host attestation or owner authorization.
No code here launches programs, emits OSC, or connects to a host.
"""
from pathlib import Path, PurePosixPath
import hashlib
import importlib.util
import os
import stat


def deliver_fixture(private_dir, report, job_id, payload, expected_sha256,
                    event='initial', resume_record=None, outcome='done'):
    admit(report)
    record = {'kind': 'synthetic-ledger-reentry-v1', 'job_id': job_id, 'input_sha256': expected_sha256}
    recovery('holder-lost', record)
    require(type(payload) is bytes and hashlib.sha256(payload).hexdigest() == expected_sha256,
            'actual input bytes do not match immutable pin')
    require(outcome in ('done', 'error', 'blocked', 'cancelled', 'unknown'), 'invalid outcome')
    if event == 'initial':
        require(resume_record is None, 'initial delivery cannot contain resume registration')
        action = 'initial-ledger-delivery'
    else:
        action = recovery(event, resume_record)
        if resume_record is not None:
            require(resume_record == record, 'resume identity or input conflict')
    root = Path(private_dir)
    temp = Path(os.environ.get('TMPDIR', ''))
    require(temp.is_absolute() and temp == temp.resolve() and temp.is_dir()
            and temp.stat().st_uid == os.getuid() and stat.S_IMODE(temp.stat().st_mode) == 0o700,
            'canonical private TMPDIR required')
    require(root.is_absolute() and root == root.resolve() and root.parent == temp,
            'fixture directory must be a canonical direct child of private TMPDIR')
    require(root.is_dir() and root.stat().st_uid == os.getuid()
            and stat.S_IMODE(root.stat().st_mode) == 0o700, 'private owned fixture directory required')
    source_root = Path(__file__).resolve().parent
    source = (source_root / 'ledger_0122.py').resolve()
    for protected in (source_root, source.parent):
        require(root != protected and root not in protected.parents and protected not in root.parents,
                'fixture output must not overlap source or dependency root')
    path = root / 'ledger.db'
    if path.exists() or path.is_symlink():
        info = path.lstat()
        require(stat.S_ISREG(info.st_mode) and info.st_uid == os.getuid()
                and stat.S_IMODE(info.st_mode) == 0o600 and info.st_nlink == 1,
                'ledger must be a private regular file, no links')
    if action in ('fresh-shell-no-job-delivery', 'observe-existing-program'):
        return {'action': action, 'native_authorized': False}
    source_bytes = source.read_bytes()
    require(hashlib.sha256(source_bytes).hexdigest()
            == '894f8b362037c997b9bd091734434ed2e1bcde44875543329cff602c7130cc91',
            'accepted ledger dependency mismatch')
    spec = importlib.util.spec_from_file_location('ledger_0122', source)
    ledger = importlib.util.module_from_spec(spec)
    # Execute only the bytes just verified; -B does not prevent cache reads.
    exec(compile(source_bytes, str(source), 'exec', dont_inherit=True), ledger.__dict__)
    row = ledger.deliver(str(path), job_id, expected_sha256, outcome)
    return dict(row, action=action, native_authorized=False)

import re


def recovery(event, record):
    require(event in ('holder-lost', 'core-restart-live-holder'), 'unmodelled lifecycle event')
    if record is not None:
        require(type(record) is dict and set(record) == {'kind', 'job_id', 'input_sha256'},
                'resume must reenter bounded ledger, never arbitrary argv')
        require(record['kind'] == 'synthetic-ledger-reentry-v1', 'synthetic record required')
        require(type(record['job_id']) is str and re.fullmatch(r'[a-z0-9][a-z0-9_-]{0,31}', record['job_id']),
                'invalid job identity')
        require(type(record['input_sha256']) is str and re.fullmatch(r'[a-f0-9]{64}', record['input_sha256']),
                'invalid immutable input digest')
    if event == 'core-restart-live-holder':
        return 'observe-existing-program'
    return 'fresh-shell-no-job-delivery' if record is None else 'ledger-reentry-not-external-replay'

COMMIT = 'd21484342a1431b018f41e753b328ad049983649'
STAGES = {'client', 'core', 'holder', 'restart'}
FIELDS = {'kind', 'release', 'source_commit', 'host_id', 'os', 'arch', 'uid',
          'isolation', 'host_sharing', 'secrets', 'agent_sockets',
          'public_endpoints', 'prefix', 'boundary', 'restart_scope', 'envs'}


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def admit(report):
    require(type(report) is dict and set(report) == FIELDS, 'exact report schema required')
    require(report['kind'] == 'synthetic-offline-report-v1', 'offline report only')
    require(report['release'] == '0.1.23' and report['source_commit'] == COMMIT, 'source pin mismatch')
    require(type(report['host_id']) is str and bool(report['host_id'].strip()), 'host identity missing')
    require(report['os'] == 'Linux' and report['arch'] in ('x86_64', 'aarch64'), 'Linux guest required')
    require(type(report['uid']) is int and report['uid'] > 0, 'nonprivileged uid required')
    require(report['isolation'] == 'disposable-os', 'OS isolation required; XDG is not a sandbox')
    for key in ('host_sharing', 'secrets', 'agent_sockets', 'public_endpoints'):
        require(type(report[key]) is list and report[key] == [], 'unsafe guest boundary: ' + key)
    require(report['boundary'] == 'whole-disposable-guest', 'prefix-only side-effect promise invalid')
    require(report['restart_scope'] == 'owned-core-and-holders-only', 'restart scope invalid')
    prefix = report['prefix']
    require(type(prefix) is str and prefix.startswith('/home/'), 'private guest prefix required')
    require(str(PurePosixPath(prefix)) == prefix and '..' not in PurePosixPath(prefix).parts
            and len(PurePosixPath(prefix).parts) >= 4, 'canonical guest prefix required')
    expected = {
        'HOME': prefix + '/h', 'TMPDIR': prefix + '/t', 'TMP': prefix + '/t', 'TEMP': prefix + '/t',
        'XDG_RUNTIME_DIR': prefix + '/r', 'XDG_STATE_HOME': prefix + '/s',
        'XDG_CONFIG_HOME': prefix + '/c', 'HC_SOCKET': prefix + '/r/c.sock',
        'HC_SESSION': 'fixture-0123', 'PATH': '/usr/bin:/bin', 'SHELL': '/bin/sh',
    }
    require(len((prefix + '/r/holder-4294967295.sock').encode()) <= 90, 'socket prefix too long')
    require(type(report['envs']) is dict and set(report['envs']) == STAGES, 'all lifecycle environments required')
    for stage in STAGES:
        require(type(report['envs'][stage]) is dict and report['envs'][stage] == expected,
                'unsafe or drifting environment: ' + stage)
    return {'offline_eligible': True, 'native_authorized': False, 'native_R9': 'BLOCKED',
            'reason': 'selected authorised isolated host and independent review still required'}
