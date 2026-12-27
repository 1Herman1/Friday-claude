"""Store commit metadata and file changes from locally available Git refs."""
import subprocess
from bitrix import connect, DATA


def index(db):
    log = subprocess.check_output([
        "git", "-c", "core.quotePath=false", "log", "--all", "HEAD",
        "--no-renames", "--name-status", "--diff-merges=first-parent",
        "--format=%x1e%H%x00%P%x00%cI%x00%an%x00%s"
    ], cwd=DATA.parent).decode(errors="replace")
    with db:
        db.execute("""CREATE TABLE IF NOT EXISTS commits(
            sha TEXT PRIMARY KEY, parents TEXT, committed TEXT, author TEXT,
            subject TEXT, files TEXT)""")
        for entry in log.split("\x1e")[1:]:
            meta, _, files = entry.partition("\n")
            db.execute("INSERT OR IGNORE INTO commits VALUES(?,?,?,?,?,?)",
                       (*meta.split("\0"), files.strip()))
    return db.execute("SELECT count(*) FROM commits").fetchone()[0]


if __name__ == "__main__":
    print("Коммитов в базе", index(connect()))
