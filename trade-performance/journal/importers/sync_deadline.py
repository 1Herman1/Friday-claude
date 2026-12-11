"""Finite scheduled-stage runner; child diagnostics never cross this boundary."""
import math
import os
import signal
import subprocess
import sys
import tempfile
import time


def run(command, seconds, grace=5):
    if not math.isfinite(seconds) or seconds <= 0 or not math.isfinite(grace) or grace <= 0:
        raise ValueError('finite positive deadline required')
    with tempfile.TemporaryFile() as output:
        child = subprocess.Popen(command, start_new_session=True,
                                 stdin=subprocess.DEVNULL, stdout=output,
                                 stderr=subprocess.DEVNULL)
        try:
            rc = child.wait(timeout=seconds)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(child.pid, signal.SIGTERM)
                time.sleep(grace)
                os.killpg(child.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            child.wait(timeout=grace)
            return 124
        if rc == 0:
            output.seek(0)
            sys.stdout.buffer.write(output.read(4096))
        return rc if rc >= 0 else 128 - rc


if __name__ == '__main__':
    try:
        sys.exit(run(sys.argv[2:], float(sys.argv[1])))
    except (OSError, ValueError, subprocess.TimeoutExpired):
        sys.exit(125)
