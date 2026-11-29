"""Which build each Plan Omega browser test uses (D5, integration step 05).

The normal build (index.html, published by GitHub Pages) carries no Plan Omega candidate
code. Tests of the candidate load the diagnostic build produced by
``python3 build.py <version> --omega-local`` (.qa-previews/omega-local.html), or the page
given in OMEGA_CANDIDATE_PAGE. A missing build is an error, never a silent skip.

The EOS/pyfa reference batches used by some candidate tests are local, unversioned QA data
under .qa-previews (or OMEGA_REFERENCE_ROOT). Without them those tests are skipped with an
explicit reason, so the run reports them as not executed instead of passed.
"""
import os
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
NORMAL_PAGE = ROOT / "index.html"
OMEGA_PAGE = Path(os.environ.get("OMEGA_CANDIDATE_PAGE", str(ROOT / ".qa-previews" / "omega-local.html")))
REFERENCE_ROOT = Path(os.environ.get("OMEGA_REFERENCE_ROOT", str(ROOT / ".qa-previews")))


def omega_page():
    """Path of the --omega-local build; fails loudly when it has not been built."""
    if not OMEGA_PAGE.is_file():
        raise AssertionError("Plan Omega tests need the diagnostic build: python3 build.py <version> --omega-local"
                             " (expected " + str(OMEGA_PAGE) + ")")
    return OMEGA_PAGE


def reference(relative):
    """Local EOS/pyfa reference file; skips the test when the unversioned data is absent."""
    path = REFERENCE_ROOT / relative
    if not path.is_file():
        raise unittest.SkipTest("Local Omega reference data not available: " + str(path))
    return path


def chromium_options():
    """Optional pinned Chromium (OMEGA_CHROME); defaults to the Playwright-managed browser."""
    return {"executable_path": os.environ["OMEGA_CHROME"]} if "OMEGA_CHROME" in os.environ else {}
