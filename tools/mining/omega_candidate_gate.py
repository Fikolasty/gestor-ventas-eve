"""Reproducible local candidate gates; no commits, publication or live ESI.

The archived reference is read-only. Browser tests use fixture responses.
This reports executed checks, not final independent certification.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
QA = ROOT / ".qa-previews"
REFERENCE = QA / "omega-pyfa-2701/reference-increment-rebuilt/reference.json"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", action="store_true")
    parser.add_argument("--iteration", choices=("01", "02", "03", "04"), default="01")
    args = parser.parse_args()
    logs = QA / ("oqs-candidate-gate" if args.iteration == "01" else "oqs-candidate-gate-" + args.iteration)
    logs.mkdir(parents=True, exist_ok=True)
    checks = []
    protected = ROOT / "index.html"
    before = digest(protected)

    def run(name, command):
        try:
            process = subprocess.run(command, cwd=ROOT, capture_output=True, text=True,
                                     encoding="utf-8", errors="replace", timeout=600)
            (logs / (name + ".log")).write_text(process.stdout + process.stderr, encoding="utf-8")
            result = {"id": name, "status": "PASS" if process.returncode == 0 else "FAIL",
                      "exit": process.returncode, "command": [str(x) for x in command]}
        except (OSError, subprocess.TimeoutExpired) as error:
            result = {"id": name, "status": "BLOCKED", "reason": str(error)}
        checks.append(result)
        print(name, result["status"], flush=True)

    run("node", ["node", "--test", *map(str, sorted((ROOT / "tests").glob("*.test.cjs")))])
    run("omega-i18n", ["node","tools/mining/omega_i18n.cjs"])
    run("benchmark-100", ["node","tools/mining/omega_benchmark.cjs"])
    run("python", [sys.executable, "-m", "unittest", "discover", "-s", "tests", "-p", "test_*.py"])
    for name in ("mining-smoke", "mining-price-flow", "mining-types", "ice-settings", "skills-integration"):
        test = ROOT / "tests" / (name + ".cjs")
        if test.exists():
            run(name, ["node", str(test)])
        else:
            checks.append({"id": name, "status": "BLOCKED", "reason": "Missing baseline test"})
    if REFERENCE.exists():
        comparison = logs / "comparison.json"
        run("eos-comparison", ["node", "tools/mining/omega_compare_reference.cjs", str(REFERENCE), str(comparison)])
        if comparison.exists():
            run("canonical-hash", ["node", "tools/mining/omega_canonical.cjs", str(comparison), str(logs / "comparison.canonical.json")])
    else:
        checks.append({"id": "eos-comparison", "status": "BLOCKED", "reason": "Archived reference not available"})
    legacy_reference = QA / "omega-legacy-reference"
    starters = legacy_reference / "t1-02/reference.json"
    destinations = legacy_reference / "t1-destination-01/reference.json"
    if starters.exists() and destinations.exists():
        run("eos-legacy-progression", ["node", "tools/mining/omega_compare_legacy.cjs",
            "src/js/domain/omega-catalog.js", str(logs / "legacy-comparison.json"), str(starters), str(destinations)])
    else:
        checks.append({"id": "eos-legacy-progression", "status": "BLOCKED", "reason": "Archived historical loadout evidence unavailable"})
    nonhulk_refs = [legacy_reference / folder / "reference.json" for folder in
                    ("nonhulk-t2-01", "nonhulk-faction-01")]
    if all(path.exists() for path in nonhulk_refs):
        run("eos-legacy-nonhulk", ["node", "tools/mining/omega_compare_legacy.cjs",
            "src/js/domain/omega-catalog.js", str(logs / "nonhulk-comparison.json"), *map(str,nonhulk_refs)])
    else:
        checks.append({"id": "eos-legacy-nonhulk", "status": "BLOCKED", "reason": "Archived non-Hulk T2/Faction evidence unavailable"})
    moon_refs = [legacy_reference / folder / "reference.json" for folder in
                 ("moon-t1-02", "moon-t2-01", "moon-faction-01")]
    if all(path.exists() for path in moon_refs):
        run("eos-moon-progression", ["node", "tools/mining/omega_compare_moon.cjs",
            "src/js/domain/omega-catalog.js", str(logs / "moon-comparison.json"), *map(str, moon_refs)])
    else:
        checks.append({"id": "eos-moon-progression", "status": "BLOCKED", "reason": "Archived Moon Ore loadout evidence unavailable"})
    moon_boost = legacy_reference / "moon-boost-01/reference.json"
    if moon_boost.exists():
        run("eos-moon-boost", ["node", "tools/mining/omega_compare_moon_boost.cjs", str(moon_boost), str(logs / "moon-boost-comparison.json")])
    else:
        checks.append({"id": "eos-moon-boost", "status": "BLOCKED", "reason": "Archived Moon boost phases unavailable"})
    recipe_archive = QA / "omega-sde-recipes"
    recipe_tables = [recipe_archive / f for f in ("release-current.json", "typeMaterials.jsonl", "compressibleTypes.jsonl", "types.jsonl")]
    if all(path.exists() for path in recipe_tables):
        generated = logs / "material-catalog-regenerated.js"
        run("sde-material-recipes", [sys.executable, "tools/mining/omega_recipes.py", "--archive", str(recipe_archive),
            "--output", str(generated), "--report", str(logs / "material-recipe-report.json")])
        match = generated.exists() and digest(generated) == digest(ROOT / "src/js/domain/omega-material-catalog.js")
        checks.append({"id": "sde-material-catalog-equality", "status": "PASS" if match else "FAIL"})
    else:
        checks.append({"id": "sde-material-recipes", "status": "BLOCKED", "reason": "Archived official tables unavailable"})
    candidate = QA / ("oqs-candidate-product-" + args.iteration)
    candidate.mkdir(exist_ok=True)
    shutil.copy2(ROOT / "build.py", candidate / "build.py")
    shutil.copytree(ROOT / "src", candidate / "src", dirs_exist_ok=True,
                    ignore=shutil.ignore_patterns("__pycache__"))
    run("canonical-candidate", [sys.executable, str(candidate / "build.py"), "1.0.235"])
    run("diagnostic", [sys.executable, "build.py", "1.0.235", "--omega-local"])
    if args.browser:
        os.environ["OMEGA_CANDIDATE_PAGE"] = str(candidate / "index.html")
        run("browser-candidate", [sys.executable, "tests/browser_omega_product_eos.py"])
        run("browser-diagnostic", [sys.executable, "tests/browser_omega_local_eos.py"])
    else:
        checks.extend({"id": name, "status": "NOT_RUN"} for name in ("browser-candidate", "browser-diagnostic"))
    unchanged = digest(protected) == before
    checks.append({"id": "root-html-preserved", "status": "PASS" if unchanged else "FAIL", "sha256": before})
    report = {"scope": "local-candidate", "checks": checks, "independentCertification": "NOT_RUN",
              "oq008": "OPEN"}
    (logs / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return int(any(c["status"] in ("FAIL", "BLOCKED") for c in checks))


if __name__ == "__main__":
    raise SystemExit(main())
