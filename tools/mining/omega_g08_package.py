"""Package the local RC03 evidence for an independent reviewer. Never runs tests or deploys."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile


ROOT = Path(__file__).resolve().parents[2]
QA = ROOT / ".qa-previews"
PREVIOUS = QA / "OQS_G08_CONDITIONS_LOCAL_VERIFIED.zip"
GATE = QA / "oqs-candidate-gate-03"
OUTPUT = QA / "OQS_G08_RC03_REVISION_INDEPENDIENTE.zip"
PYFA = QA / "omega-pyfa-2701"
MATRICES = ("t1-02", "t1-destination-01", "moon-t1-02", "moon-t2-01",
            "moon-faction-01", "nonhulk-t2-01", "nonhulk-faction-01", "moon-boost-01")
TEXT = {".py", ".md", ".cjs", ".js", ".css", ".json", ".html", ".yml", ".txt"}


def digest(stream):
    return hashlib.file_digest(stream, "sha256").hexdigest()


def items():
    selected = set()

    def add(path):
        if path.is_symlink() or not path.is_file() or not path.resolve().is_relative_to(ROOT):
            raise ValueError(f"Expected local regular file: {path}")
        selected.add(path)

    for name in ("AGENTS.md", "README.md", "build.py", "index.html"):
        add(ROOT / name)
    for name in ("ARCHITECTURE", "SPEC", "SDD", "DSS", "EVE_PRODUCT_DESIGN_PROTOCOL",
                 "PRODUCT_DESIGN_REFINEMENT", "MARKET_MOVES_EXECUTION_PLAN"):
        add(ROOT / "docs" / (name + ".md"))
    for pattern in ("docs/*[Oo][Mm][Ee][Gg][Aa]*.md", "docs/OQS/*.md",
                    "docs/references/Gas Cloud Harvester II (60314).csv",
                    "src/**/*", "tests/*.py", "tests/*.cjs", "tools/mining/*.py",
                    "tools/mining/*.cjs", ".github/workflows/*.yml"):
        for path in ROOT.glob(pattern):
            if path.is_file() and "__pycache__" not in path.parts and path.suffix != ".pyc":
                add(path)
    for pattern in ("omega-*.xml", "reference-increment-rebuilt/*.csv",
                    "reference-increment-rebuilt/*.json"):
        for path in PYFA.glob(pattern):
            add(path)
    for name in MATRICES:
        folder = QA / "omega-legacy-reference" / name
        add(folder / "reference.json")
        for path in sorted(folder.rglob("*")):
            if path.suffix in {".csv", ".xml", ".json"}:
                add(path)
    for name in ("release-current.json", "typeMaterials.jsonl", "compressibleTypes.jsonl",
                 "types.jsonl", "recipe-report.json"):
        add(QA / "omega-sde-recipes" / name)
    for path in GATE.iterdir():
        if path.suffix in {".json", ".log", ".js", ".md"}:
            add(path)
    for path in (QA / "oqs-candidate-visual-oqs-candidate-product-03").glob("*.png"):
        add(path)
    add(QA / "oqs-candidate-product-03/index.html")
    add(QA / "omega-local.html")
    return sorted(selected)


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


GUIDE = """# Revisión independiente G08 · RC03 local

Empieza por docs/OQS/PLAN_OMEGA_PRODUCT_GATE_MATRIX.md y docs/OQS/QUALITY_LEDGER.md.
Para continuar el desarrollo consulta docs/MARKET_MOVES_EXECUTION_PLAN.md y
docs/PLAN_OMEGA_HANDOFF_PROGRAMADOR.md. El dictamen del asesor sigue pendiente.

El HTML candidato se encuentra en .qa-previews/oqs-candidate-product-03/index.html.
El diagnóstico --omega-local se encuentra en .qa-previews/omega-local.html.
El index.html de la raíz es la referencia protegida previa. Las pruebas de ESI
y mercado en navegador utilizan respuestas sintéticas. Las observaciones de
EOS están archivadas por separado de las comparaciones y de los perfiles manuales.

En evidencias (.qa-previews/oqs-candidate-gate-03/) se conservan el primer
resultado global, los reintentos y el registro corregido. Compara los resultados
del asesor con los registros originales antes de emitir su dictamen. Extrae el
ZIP en una carpeta nueva y usa una copia para ejecutar pruebas porque el gate
vuelve a generar logs. No se requiere una cuenta de EVE ni acceso a LIVE.

Reproducción en PowerShell desde la raíz extraída, con Python 3.12, Node 26,
Chrome y playwright==1.56.0 instalados en el entorno de Python:

```powershell
$env:OMEGA_CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
python tools/mining/omega_candidate_gate.py --iteration 03 --browser
$env:OMEGA_CANDIDATE_DIR = (Resolve-Path .qa-previews/oqs-candidate-product-03).Path
python tools/mining/omega_browser_regression.py --full
```

El gate local incorpora las fuentes, tests, insumos SDE 3744011 y observaciones
Pyfa 2.70.1/SDE 3724492 necesarias para comparar sin instalar Pyfa.
Para reconstruir EOS desde el origen usar docs/OQS/PYFA_REPRODUCE.md.

REVISION/manifest.json enumera archivo, tamaño y SHA256. El manifiesto no se
incluye a sí mismo. REVISION/diferencias.patch compara los archivos de texto
comunes al paquete anterior y a esta candidata, con ambos extremos identificados
en REVISION/procedencia.json. Los archivos nuevos se entregan completos.
Los workflows se incluyen como entradas de tests. Este ZIP no es un parche para
aplicar a main ni un artefacto de despliegue.
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--assemble", action="store_true")
    args = parser.parse_args()
    paths = items()
    if not args.assemble:
        print(f"{len(paths)} inputs, {sum(p.stat().st_size for p in paths)} bytes")
        return
    import difflib
    full = (GATE / "browser-full-csp-corrected.log").read_text(encoding="utf-8-sig")
    if not re.search(r"Ran 180 tests in [\d.]+s\s+OK\s*$", full):
        raise SystemExit("Missing clean Chromium full result. Existing ZIP preserved.")
    report = json.loads((GATE / "report.json").read_text(encoding="utf8"))
    if (not report["checks"] or any(c["status"] != "PASS" for c in report["checks"])
            or report["independentCertification"] != "NOT_RUN" or report["oq008"] != "OPEN"):
        raise SystemExit("Gate requires review. Existing ZIP preserved.")
    with TemporaryDirectory(dir=QA, prefix="g08-build-") as tmp:
        stage = Path(tmp)
        meta = stage / "REVISION"
        meta.mkdir()
        (meta / "LEEME.md").write_text(GUIDE, encoding="utf8")
        entries = {p.relative_to(ROOT).as_posix(): p for p in paths}
        with PREVIOUS.open("rb") as f:
            previous_hash = digest(f)
        if previous_hash != "75b9626f5be8d6aae208236d3949d53b721d11cafacaf1bf554ad6aec6a43e1f":
            raise ValueError("Unexpected previous review ZIP")
        with ZipFile(PREVIOUS) as old, (meta / "diferencias.patch").open("w", encoding="utf8", newline="\n") as diff:
            prior_paths = set(old.namelist())
            for name in sorted(prior_paths & entries.keys()):
                if name.startswith(".qa-previews/") or Path(name).suffix not in TEXT:
                    continue
                before = old.read(name).decode("utf-8-sig").splitlines()
                after = entries[name].read_text(encoding="utf-8-sig").splitlines()
                for line in difflib.unified_diff(before, after, "a/" + name, "b/" + name, lineterm=""):
                    diff.write(line + "\n")
        provenance = {"previous": PREVIOUS.name, "previousSHA256": previous_hash,
                      "localHead": git("rev-parse", "HEAD").decode().strip(),
                      "branch": git("branch", "--show-current").decode().strip(),
                      "newPaths": sorted(entries.keys()-prior_paths),
                      "priorPathsExcluded": sorted(prior_paths-entries.keys()),
                      "review": "NOT_RUN", "OQ-008": "OPEN"}
        (meta / "procedencia.json").write_text(json.dumps(provenance, indent=2), encoding="utf8")
        entries.update({p.relative_to(stage).as_posix(): p for p in meta.iterdir()})
        checksum = {}
        out = stage / OUTPUT.name
        with ZipFile(out, "w", ZIP_DEFLATED, compresslevel=5) as archive:
            for name, path in sorted(entries.items()):
                with path.open("rb") as stream:
                    checksum[name] = {"bytes": path.stat().st_size, "sha256": digest(stream)}
                archive.write(path, name)
            archive.writestr("REVISION/manifest.json", json.dumps(checksum, indent=2))
        with ZipFile(out) as archive:
            for name, info in checksum.items():
                with archive.open(name) as stream:
                    if archive.getinfo(name).file_size != info["bytes"] or digest(stream) != info["sha256"]:
                        raise RuntimeError(f"Checksum mismatch: {name}")
        if OUTPUT.exists():
            raise FileExistsError(f"Preserve previous output: {OUTPUT}")
        shutil.move(out, OUTPUT)
    with OUTPUT.open("rb") as stream:
        print(OUTPUT, len(checksum), digest(stream))


if __name__ == "__main__":
    main()
