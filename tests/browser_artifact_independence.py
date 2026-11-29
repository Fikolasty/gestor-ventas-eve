"""Each browser case prepares the artifact it checks, without depending on the other build.

Independent review of step 05 (finding 4). The selected cases run in a temporary copy of
tests/ that holds ONLY one artifact: the normal index.html or the --omega-local preview.
A case that needed the missing artifact fails there (it is never skipped).
"""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

from omega_build import NORMAL_PAGE, omega_page

ROOT = Path(__file__).resolve().parents[1]


class ArtifactIndependence(unittest.TestCase):
    def run_only_with(self, artifact, relative, names):
        """Runs unittest `names` in a copy of tests/ that has only `artifact` at `relative`."""
        if not artifact.is_file():
            raise AssertionError("Missing build artifact: " + str(artifact))
        with tempfile.TemporaryDirectory(prefix="mm-artifact-") as tmp:
            tmp = Path(tmp)
            shutil.copytree(ROOT / "tests", tmp / "tests",
                            ignore=shutil.ignore_patterns("__pycache__", "artifacts"))
            (tmp / relative).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(artifact, tmp / relative)
            env = dict(os.environ)
            env.pop("OMEGA_CANDIDATE_PAGE", None)
            env["PYTHONPATH"] = os.pathsep.join(p for p in (str(tmp / "tests"), env.get("PYTHONPATH")) if p)
            result = subprocess.run([sys.executable, "-m", "unittest", "-v", *names], cwd=tmp / "tests",
                                    env=env, capture_output=True, text=True, encoding="utf-8")
            self.assertEqual(result.returncode, 0, result.stderr[-3000:])
            self.assertIn("OK", result.stderr)
            self.assertNotIn("skipped", result.stderr)

    def test_sales_skill_permission_contract_runs_on_the_normal_build_alone(self):
        self.run_only_with(NORMAL_PAGE, "index.html", [
            "browser_esi_settings.ESISettingsTests.test_sales_keeps_manual_and_synced_values_when_skill_permission_is_lost"])

    def test_theme_omega_cases_run_on_the_preview_alone(self):
        self.run_only_with(omega_page(), ".qa-previews/omega-local.html", [
            "browser_theme.ThemeBrowserTests.test_mining_editorial_guide_with_omega_candidate_build",
            "browser_theme.ThemeBrowserTests.test_omega_esi_retention_notice_is_visible_in_both_languages"])

    def test_theme_normal_case_runs_on_the_normal_build_alone(self):
        self.run_only_with(NORMAL_PAGE, "index.html", [
            "browser_theme.ThemeBrowserTests.test_mining_editorial_guide_navigates_calculators_bilingually"])


if __name__ == "__main__":
    unittest.main()
