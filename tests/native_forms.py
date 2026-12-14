"""Optional browser regressions. Exercise real native <form> POSTs on loopback."""
from contextlib import contextmanager
from pathlib import Path
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
CASES = {
    "axiom-robotics": ("login", "engineer", "/cabinet"),
    "polyus": ("username", "observer", "/account"),
    "nashlos": ("username", "visitor-a", "/cabinet"),
}


@contextmanager
def application(case):
    """A new copy prevents tests from touching local accounts and existing data."""
    with tempfile.TemporaryDirectory() as tmp:
        cwd = Path(tmp) / case
        shutil.copytree(ROOT / case, cwd,
                        ignore=shutil.ignore_patterns("var", "instance", "data", "__pycache__", "*.db", "*.sqlite*"))
        args = [sys.executable, "-X", "utf8", "-B", "-u", "app.py", "--port", "0"]
        if case == "axiom-robotics":
            args.append("--demo")
        proc = subprocess.Popen(args, cwd=cwd, stdout=subprocess.PIPE, encoding="utf-8")
        try:
            passwords = {"engineer": "Axiom-client-demo-83"}
            for line in proc.stdout:
                if line.strip().startswith("observer "):
                    name, password = line.split()
                    passwords[name] = password
                address = re.search(r"http://127\.0\.0\.1:\d+", line)
                if address:
                    if case == "nashlos":
                        lines = (cwd / "instance" / "demo-access.txt").read_text(encoding="utf-8").splitlines()
                        passwords.update(line.split(": ", 1) for line in lines)
                    yield address.group(), passwords[CASES[case][1]]
                    return
            raise RuntimeError(f"{case}: server did not start")
        finally:
            proc.terminate()
            proc.wait(timeout=5)
            proc.stdout.close()


class NativeForms(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = sync_playwright().start()
        cls.addClassCleanup(cls.engine.stop)
        cls.browser = cls.engine.chromium.launch(
            headless=True, executable_path=os.environ.get("CHROMIUM_PATH") or None)
        cls.addClassCleanup(cls.browser.close)

    def test_same_origin_submit(self):
        for case, (field, login, expected) in CASES.items():
            with self.subTest(project=case), application(case) as (origin, password):
                page = self.browser.new_page()
                try:
                    page.goto(origin + "/login")
                    page.locator(f"input[name={field}]").fill(login)
                    page.locator("input[type=password]").fill(password)
                    with page.expect_response(lambda r: r.request.method == "POST" and r.url == origin + "/login") as event:
                        page.locator("input[type=password]").press("Enter")
                    response = event.value
                    self.assertEqual(response.request.headers.get("origin"), origin)
                    self.assertEqual(response.status, 303)
                    page.wait_for_url(origin + expected)
                finally:
                    page.close()


if __name__ == "__main__":
    unittest.main()
