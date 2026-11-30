"""Read-only local inventory/hash guard. Never follows external provenance paths."""
import hashlib,json,sys
from pathlib import Path

def verify_local(root):
    if sys.flags.optimize:
        raise RuntimeError('Run without -O: inherited contract assertions are required')
    root=Path(root).resolve()
    manifest=json.loads((root/'manifest.json').read_text())
    entries=manifest['files']
    names=[x['path'] for x in entries]
    actual={p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file()}
    if len(names)!=len(set(names)) or manifest['file_count']!=len(names):
        raise ValueError('manifest count/duplicate mismatch')
    if actual!=set(names)|{'manifest.json','manifest.sha256'}:
        raise ValueError('local inventory mismatch')
    for x in entries:
        p=root/x['path']
        if not p.resolve().is_relative_to(root) or p.is_symlink():
            raise ValueError('nonlocal manifest path: '+x['path'])
        data=p.read_bytes()
        if len(data)!=x['bytes'] or hashlib.sha256(data).hexdigest()!=x['sha256']:
            raise ValueError('local payload hash mismatch: '+x['path'])
    expected=''.join(x['sha256']+'  '+x['path']+'\n' for x in entries)
    if (root/'manifest.sha256').read_text()!=expected:
        raise ValueError('manifest.sha256 mismatch')
    return {'status':'PASS_LOCAL_INTEGRITY','files':len(entries),'external_provenance':'NOT_VERIFIED'}
