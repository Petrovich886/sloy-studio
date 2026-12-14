"""Choose a local demo and open its real bound port; no downloads or shell calls."""
from pathlib import Path
import argparse
import re
import subprocess
import sys
import webbrowser

ROOT = Path(__file__).resolve().parent
PROJECTS = [
    ("axiom-robotics", "AXIOM Robotics · сметы", ["--demo"]),
    ("polyus", "Полюс · планы наблюдений", []),
    ("oborot", "Оборот · бронирование пластинок", ["--demo"]),
    ("nashlos", "Нашлось! · заявки на находки", []),
    ("ottisk", "Оттиск · модерация постеров", []),
]


def choose():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", nargs="?", choices=[p[0] for p in PROJECTS])
    parser.add_argument("--no-browser", action="store_true", help="Print the URL without opening a tab.")
    args = parser.parse_args()
    if args.case:
        return next(p for p in PROJECTS if p[0] == args.case), args.no_browser
    for index, (_, label, _) in enumerate(PROJECTS, 1):
        print(f"{index}. {label}")
    while True:
        answer = input("Номер проекта (1–5, 0 — выход): ").strip()
        if answer == "0":
            raise SystemExit(0)
        if answer in {"1", "2", "3", "4", "5"}:
            return PROJECTS[int(answer) - 1], args.no_browser


def main():
    if sys.version_info < (3, 10):
        raise SystemExit("Нужен Python 3.10 или новее.")
    (folder, label, extra), no_browser = choose()
    print(f"\n{label}. Оставьте это окно открытым. Остановка: Ctrl+C.", flush=True)
    # Each app binds loopback itself. Port 0 lets the OS select an unused port
    # without a check-then-bind race. Never open a URL supplied by a visitor.
    command = [sys.executable, "-X", "utf8", "-u", "-B", "app.py", "--port", "0", *extra]
    with subprocess.Popen(command, cwd=ROOT / folder, stdout=subprocess.PIPE,
                          encoding="utf-8", errors="replace") as child:
        opened = False
        try:
            for line in child.stdout:
                print(line, end="", flush=True)
                match = re.search(r"http://127\.0\.0\.1:(\d{1,5})\b", line)
                if match and not opened and not no_browser:
                    opened = True
                    port = int(match[1])
                    if 0 < port <= 65535:
                        try:
                            if not webbrowser.open_new_tab(f"http://127.0.0.1:{port}/"):
                                print("Вкладка не открылась. Скопируйте адрес выше в браузер.")
                        except (OSError, webbrowser.Error):
                            print("Скопируйте адрес выше в браузер.")
            return child.wait()
        finally:
            if child.poll() is None:
                child.terminate()
                try:
                    child.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    child.kill()
                    child.wait()


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (KeyboardInterrupt, EOFError):
        print("\nОстановлено.")
