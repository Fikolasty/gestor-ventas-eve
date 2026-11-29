"""Run existing Chromium regressions against the isolated candidate build.

Only the executable path and DNS isolation are configured here. Tests may
intercept requests with their existing deterministic fixtures.
"""
import argparse
import os
from pathlib import Path
import shutil
import sys
import unittest

from playwright.sync_api import BrowserType

ROOT = Path(__file__).resolve().parents[2]
CANDIDATE = Path(os.environ.get("OMEGA_CANDIDATE_DIR", str(ROOT / ".qa-previews/oqs-candidate-product-01")))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--full", action="store_true")
    args = parser.parse_args()
    if not (CANDIDATE / "index.html").is_file():
        raise RuntimeError("Run omega_candidate_gate.py first")
    if not os.environ.get("OMEGA_CHROME"):
        raise RuntimeError("Set OMEGA_CHROME to the tested Chromium executable")
    shutil.copytree(ROOT / "tests", CANDIDATE / "tests", dirs_exist_ok=True,
                    ignore=shutil.ignore_patterns("__pycache__"))
    original_launch = BrowserType.launch

    def isolated_launch(self, *args, **kwargs):
        kwargs.setdefault("executable_path", os.environ["OMEGA_CHROME"])
        kwargs["args"] = [*(kwargs.get("args") or []),
                          "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"]
        return original_launch(self, *args, **kwargs)

    BrowserType.launch = isolated_launch
    os.chdir(CANDIDATE)
    sys.path.insert(0, str(CANDIDATE / "tests"))
    names = ["browser_theme", "browser_esi_settings", "browser_select_chevrons",
             "browser_omega_navigation", "browser_global_brand"]
    if args.full:
        names = sorted(path.stem for path in (CANDIDATE / "tests").glob("browser_*.py")
                       if path.stem not in ("browser_omega_product_eos", "browser_omega_local_eos"))
    suite = unittest.defaultTestLoader.loadTestsFromNames(names)
    outcome = unittest.TextTestRunner(verbosity=2).run(suite)
    return int(not outcome.wasSuccessful())


if __name__ == "__main__":
    raise SystemExit(main())
