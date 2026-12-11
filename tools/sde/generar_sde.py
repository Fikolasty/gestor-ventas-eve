#!/usr/bin/env python3
"""Genera los JSON estáticos de src/data/sde/ a partir del SDE oficial de EVE (JSONL).

Uso:
    python tools/sde/generar_sde.py [--zip RUTA] [--out src/data/sde]

Solo biblioteca estándar. Sin --zip descarga el último build a una carpeta
temporal (fuera del repo) que se borra al terminar. La salida es determinista:
mismo build -> mismos bytes (sin fecha de generación).
"""
import argparse
import json
import re
import shutil
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

BASE_URL = "https://developers.eveonline.com/static-data/tranquility/"
LATEST_URL = BASE_URL + "latest.jsonl"
ZIP_URL = BASE_URL + "eve-online-static-data-{build}-jsonl.zip"
USER_AGENT = "sde-json-generator/1.0"

DEFAULT_OUT = Path(__file__).resolve().parents[2] / "src" / "data" / "sde"

FUEL_BLOCK_GROUP = "Fuel Block"
FUEL_BLOCK_NAMES = {
    "Helium Fuel Block", "Hydrogen Fuel Block", "Nitrogen Fuel Block", "Oxygen Fuel Block",
}
ICE_GROUP = "Ice"

# (typeId, nombre en, atributo dogma con el valor por nivel, unidad)
SKILLS = [
    (3380, "Industry", "manufacturingTimeBonus"),
    (3388, "Advanced Industry", "advancedIndustrySkillIndustryJobTimeBonus"),
    (3385, "Reprocessing", "refiningYieldMutator"),
    (3389, "Reprocessing Efficiency", "refiningYieldMutator"),
    (18025, "Ice Processing", "refiningYieldMutator"),
]

FORMULAS = {
    "fabricacionMateriales": {
        "formula": "max(runs, ceil(round(runs * base * (1 - ME/100) * bonoEstructura, 2)))",
        "nota": "Ninguna skill da ME: ME = investigacion del blueprint + estructura/rigs.",
        "fuente": "documentación",
        "referencia": "EVE University, «Industry» (wiki.eveuniversity.org/Industry)",
    },
    "fabricacionTiempo": {
        "formula": (
            "base * (1 - TE/100) * (1 + Industry * nivel/100) * "
            "(1 + AdvancedIndustry * nivel/100) * bonosEstructuraRig"
        ),
        "nota": (
            "Industry y AdvancedIndustry: valuePerLevel de skills[] (en % por nivel, negativo). "
            "TE y bonos de estructura/rig no estan en el SDE."
        ),
        "fuente": "SDE (valores por nivel de las skills) y documentación (TE, estructura, rigs)",
        "referencia": "EVE University, «Industry» (wiki.eveuniversity.org/Industry)",
    },
    "refinado": {
        "formula": (
            "rendimiento = base * (1 + rig * multSeguridad) * (1 + 0.055 si Tatara) * "
            "(1 + Reprocessing*n/100) * (1 + ReprocessingEfficiency*n/100) * "
            "(1 + IceProcessing*n/100) * (1 + implante)"
        ),
        "nota": (
            "base de estructura 50 %; rigs, multSeguridad, bono Tatara e implantes no estan en el SDE. "
            "Cantidades de ice_yields.json = por portionSize, antes de skills."
        ),
        "fuente": "documentación",
        "referencia": "EVE University, «Reprocessing» (wiki.eveuniversity.org/Reprocessing)",
    },
}

ICE_YIELDS_NOTA = (
    "Cantidades de typeMaterials por portionSize, antes de skills. "
    "El SDE no contiene tiempo de refinado (el reprocesado es instantaneo en el juego), por eso no se incluye. "
    "Los tipos sin typeMaterials (materials vacio) no son reprocesables segun el SDE."
)

ICE_BY_REGION_NOTA = (
    "No disponible en el SDE: los campos de hielo son anomalias dinamicas; "
    "el SDE no tiene cinturones de hielo estaticos ni los expone ESI."
)
ICE_BY_REGION_REGLA = (
    "Solo orientativo, sin verificar con el SDE: en espacio de alta seguridad aparecen los hielos basicos "
    "(Clear Icicle, Glacial Mass, Blue Ice, White Glaze); los de grado superior (Glare Crust, Dark Glitter, "
    "Gelidus, Krystallos) aparecen en baja seguridad y nullsec. Cual aparece depende de la region de facción."
)


SYSTEMS_NOTA = (
    "Sistemas de k-space (regionID < 11000000) de mapSolarSystems y mapRegions. "
    "Cada fila: [solarSystemID, nombre en, indice en regions, seguridad]; seguridad h si securityStatus >= 0.45, "
    "l si > 0 y n en el resto (mismos umbrales que Produccion). El SDE no dice que hielo hay en cada sistema."
)
KSPACE_REGION_LIMIT = 11000000


class SdeError(Exception):
    pass


def http_get(url):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    return urllib.request.urlopen(req, timeout=120)


def fetch_latest():
    with http_get(LATEST_URL) as resp:
        info = json.loads(resp.read().decode("utf-8").splitlines()[0])
    for key in ("buildNumber", "releaseDate"):
        if key not in info:
            raise SdeError(f"latest.jsonl sin campo {key}: {info}")
    return info


def download_zip(build, dest_dir):
    dest = Path(dest_dir) / f"eve-online-static-data-{build}-jsonl.zip"
    with http_get(ZIP_URL.format(build=build)) as resp, open(dest, "wb") as out:
        shutil.copyfileobj(resp, out, 1 << 20)
    return dest


def rows(zf, name):
    """Itera las filas de <name>.jsonl dentro del zip."""
    member = name + ".jsonl"
    try:
        info = zf.getinfo(member)
    except KeyError:
        raise SdeError(f"el zip no contiene {member}")
    with zf.open(info) as handle:
        for line in handle:
            line = line.strip()
            if line:
                yield json.loads(line.decode("utf-8"))


def need(obj, key, where):
    if key not in obj:
        raise SdeError(f"falta el campo «{key}» en {where}")
    return obj[key]


def sde_info_from_zip(zf, zip_path):
    info = None
    if "_sde.jsonl" in zf.namelist():
        first = next(rows(zf, "_sde"), None)
        if first:
            info = {"buildNumber": need(first, "buildNumber", "_sde.jsonl"),
                    "releaseDate": need(first, "releaseDate", "_sde.jsonl")}
    if info is None:
        match = re.search(r"-(\d+)-jsonl\.zip$", Path(zip_path).name)
        if not match:
            raise SdeError("no se pudo determinar el build: el zip no tiene _sde.jsonl ni -<build>-jsonl.zip en el nombre")
        raise SdeError(f"el zip (build {match.group(1)}) no trae _sde.jsonl con releaseDate; no se adivina")
    return info


def load_sources(zf):
    """Lee solo lo necesario del zip. Devuelve estructuras ligeras."""
    groups = {}
    for g in rows(zf, "groups"):
        groups[need(g, "_key", "groups")] = need(need(g, "name", "groups"), "en", "groups.name")

    types = {}
    for t in rows(zf, "types"):
        key = need(t, "_key", "types")
        name = need(t, "name", f"types[{key}]")
        types[key] = {
            "en": name.get("en"),
            "es": name.get("es"),
            "volume": t.get("volume"),
            "groupId": t.get("groupID"),
            "portionSize": t.get("portionSize"),
            "published": bool(t.get("published")),
        }

    blueprints = {b["_key"]: b for b in rows(zf, "blueprints")}
    # Las filas con solo randomizedMaterials (tipos aleatorizados) no son rendimientos fijos: se ignoran.
    materials = {m["_key"]: m["materials"] for m in rows(zf, "typeMaterials") if "materials" in m}

    attributes = {a["_key"]: need(a, "name", f"dogmaAttributes[{a['_key']}]") for a in rows(zf, "dogmaAttributes")}
    wanted = {s[0] for s in SKILLS}
    dogma = {}
    for d in rows(zf, "typeDogma"):
        if d["_key"] in wanted:
            dogma[d["_key"]] = need(d, "dogmaAttributes", f"typeDogma[{d['_key']}]")
    return groups, types, blueprints, materials, attributes, dogma


def load_map(zf):
    """Regiones y sistemas de k-space: solo id, nombre en, region y estado de seguridad."""
    regions = {}
    for r in rows(zf, "mapRegions"):
        key = need(r, "_key", "mapRegions")
        if key < KSPACE_REGION_LIMIT:
            regions[key] = need(need(r, "name", f"mapRegions[{key}]"), "en", f"mapRegions[{key}].name")
    systems = []
    for s in rows(zf, "mapSolarSystems"):
        key = need(s, "_key", "mapSolarSystems")
        region = need(s, "regionID", f"mapSolarSystems[{key}]")
        if region >= KSPACE_REGION_LIMIT:
            continue
        systems.append((key, need(need(s, "name", f"mapSolarSystems[{key}]"), "en", f"mapSolarSystems[{key}].name"),
                        region, need(s, "securityStatus", f"mapSolarSystems[{key}]")))
    return regions, systems


def security_class(status):
    # Mismos umbrales que src/js/services/production.js (high >= .45, low > 0, null resto).
    return "h" if status >= 0.45 else "l" if status > 0 else "n"


def build_systems(regions, systems):
    used = sorted({region for _, _, region, _ in systems})
    missing = [region for region in used if region not in regions]
    if missing:
        raise SdeError(f"sistemas con regionID sin nombre en mapRegions: {missing[:5]}")
    names = sorted(regions[region] for region in used)
    index = {region: names.index(regions[region]) for region in used}
    if len(set(names)) != len(names):
        raise SdeError("dos regiones de k-space con el mismo nombre")
    out = []
    seen_ids, seen_names = set(), set()
    for key, name, region, status in sorted(systems):
        if not isinstance(key, int) or key in seen_ids:
            raise SdeError(f"solarSystemID repetido o no entero: {key}")
        if not name or name.lower() in seen_names:
            raise SdeError(f"nombre de sistema vacio o repetido: {name!r}")
        seen_ids.add(key)
        seen_names.add(name.lower())
        out.append([key, name, index[region], security_class(status)])
    if not out:
        raise SdeError("mapSolarSystems sin sistemas de k-space")
    return names, out


def mats(items, key_name, where):
    out = [{"typeId": need(m, key_name, where), "quantity": need(m, "quantity", where)} for m in items]
    return sorted(out, key=lambda m: m["typeId"])


def build_blueprints(types, blueprints):
    result = []
    for bp_id in sorted(blueprints):
        bp = blueprints[bp_id]
        where = f"blueprints[{bp_id}]"
        activities = need(bp, "activities", where)
        manuf = activities.get("manufacturing")
        if not manuf or not types.get(bp_id, {}).get("published"):
            continue
        products = need(manuf, "products", where + ".manufacturing")
        if len(products) != 1:
            raise SdeError(f"{where}: se esperaba un producto de fabricacion y hay {len(products)}")
        product = products[0]
        product_id = need(product, "typeID", where + ".products")
        if not types.get(product_id, {}).get("published"):
            continue
        copying = activities.get("copying")
        result.append({
            "blueprintTypeId": bp_id,
            "productTypeId": product_id,
            "productQuantity": need(product, "quantity", where + ".products"),
            "time": need(manuf, "time", where + ".manufacturing"),
            "materials": mats(manuf.get("materials", []), "typeID", where + ".materials"),
            "maxProductionLimit": need(bp, "maxProductionLimit", where),
            "copyTime": need(copying, "time", where + ".copying") if copying else None,
        })
    return result


def build_fuel_blocks(groups, types, blueprint_rows):
    by_product = {b["productTypeId"]: b for b in blueprint_rows}
    result = []
    for type_id in sorted(types):
        t = types[type_id]
        if not t["published"] or groups.get(t["groupId"]) != FUEL_BLOCK_GROUP:
            continue
        if t["en"] not in FUEL_BLOCK_NAMES:
            continue
        bp = by_product.get(type_id)
        if bp is None:
            raise SdeError(f"fuel block {t['en']} ({type_id}) sin blueprint de fabricacion")
        result.append({
            "typeId": type_id,
            "blueprintTypeId": bp["blueprintTypeId"],
            "blocksPerRun": bp["productQuantity"],
            "time": bp["time"],
            "maxProductionLimit": bp["maxProductionLimit"],
            "materials": bp["materials"],
        })
    found = {types[r["typeId"]]["en"] for r in result}
    if found != FUEL_BLOCK_NAMES:
        raise SdeError(f"fuel blocks encontrados {sorted(found)}, esperados {sorted(FUEL_BLOCK_NAMES)}")
    return result


def build_ice_yields(groups, types, materials):
    result = []
    for type_id in sorted(types):
        t = types[type_id]
        if not t["published"] or groups.get(t["groupId"]) != ICE_GROUP:
            continue
        if t["volume"] is None or t["portionSize"] is None:
            raise SdeError(f"hielo {t['en']} ({type_id}) sin volume/portionSize")
        result.append({
            "typeId": type_id,
            "volume": t["volume"],
            "portionSize": t["portionSize"],
            "materials": mats(materials.get(type_id, []), "materialTypeID", f"typeMaterials[{type_id}]"),
        })
    if not result:
        raise SdeError("no se encontro ningun tipo del grupo Ice")
    return result


def build_skills(types, attributes, dogma):
    attr_by_name = {}
    for attr_id, name in attributes.items():
        attr_by_name.setdefault(name, attr_id)
    result = []
    for type_id, name, attr_name in SKILLS:
        if types.get(type_id, {}).get("en") != name:
            raise SdeError(f"el typeId {type_id} ya no es la skill «{name}»")
        attr_id = attr_by_name.get(attr_name)
        if attr_id is None:
            raise SdeError(f"dogmaAttributes no contiene {attr_name}")
        value = next((a["value"] for a in dogma.get(type_id, []) if a["attributeID"] == attr_id), None)
        if value is None:
            raise SdeError(f"la skill {name} no tiene el atributo {attr_name} en typeDogma")
        result.append({
            "typeId": type_id,
            "attributeId": attr_id,
            "attributeName": attr_name,
            "valuePerLevel": value,
            "unidad": "% por nivel",
            "fuente": "SDE",
        })
    return result


def collect_type_ids(blueprint_rows, fuel_rows, ice_rows, skill_rows):
    ids = set()
    for b in blueprint_rows:
        ids.update((b["blueprintTypeId"], b["productTypeId"]))
        ids.update(m["typeId"] for m in b["materials"])
    for f in fuel_rows:
        ids.update((f["typeId"], f["blueprintTypeId"]))
        ids.update(m["typeId"] for m in f["materials"])
    for i in ice_rows:
        ids.add(i["typeId"])
        ids.update(m["typeId"] for m in i["materials"])
    ids.update(s["typeId"] for s in skill_rows)
    return ids


def build_types(types, ids):
    out = {}
    for type_id in sorted(ids):
        t = types.get(type_id)
        if t is None or not t["en"]:
            raise SdeError(f"typeId {type_id} usado sin nombre en types.jsonl")
        # Blueprints y skills no tienen volume en el SDE: se deja null, no se inventa.
        out[str(type_id)] = {"en": t["en"], "es": t["es"], "volume": t["volume"], "groupId": t["groupId"]}
    return out


def generate(zip_path, sde):
    with zipfile.ZipFile(zip_path) as zf:
        zip_info = sde_info_from_zip(zf, zip_path)
        if sde and sde != zip_info:
            raise SdeError(f"latest.jsonl {sde} no coincide con _sde.jsonl del zip {zip_info}")
        sde = zip_info
        groups, types, blueprints, materials, attributes, dogma = load_sources(zf)
        regions, systems = load_map(zf)

    blueprint_rows = build_blueprints(types, blueprints)
    fuel_rows = build_fuel_blocks(groups, types, blueprint_rows)
    ice_rows = build_ice_yields(groups, types, materials)
    skill_rows = build_skills(types, attributes, dogma)
    type_map = build_types(types, collect_type_ids(blueprint_rows, fuel_rows, ice_rows, skill_rows))
    region_names, system_rows = build_systems(regions, systems)

    meta = {"buildNumber": sde["buildNumber"], "releaseDate": sde["releaseDate"]}
    return {
        "blueprints.json": {"sde": meta, "blueprints": blueprint_rows},
        "fuel_blocks.json": {"sde": meta, "fuelBlocks": fuel_rows},
        "ice_yields.json": {"sde": meta, "nota": ICE_YIELDS_NOTA, "ices": ice_rows},
        "skills.json": {"sde": meta, "formulas": FORMULAS, "skills": skill_rows},
        "ice_by_region.json": {
            "sde": meta,
            "disponible": False,
            "nota": ICE_BY_REGION_NOTA,
            "reglaConocida": ICE_BY_REGION_REGLA,
            "regiones": [],
        },
        "types.json": {"sde": meta, "types": type_map},
        "systems.json": {"sde": meta, "nota": SYSTEMS_NOTA, "regions": region_names, "systems": system_rows},
    }


def serialize(obj):
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, indent=1) + "\n"


def write_all(files, out_dir):
    rendered = {name: serialize(obj) for name, obj in files.items()}  # todo en memoria antes de escribir
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, text in rendered.items():
        with open(out_dir / name, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(text)
        print(f"{name}: {len(text.encode('utf-8')):,} bytes")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--zip", help="zip SDE JSONL local (si no, se descarga el ultimo build)")
    parser.add_argument("--out", default=str(DEFAULT_OUT), help="carpeta de salida (por defecto src/data/sde)")
    args = parser.parse_args(argv)

    tmp = None
    try:
        sde = None
        if args.zip:
            zip_path = args.zip
        else:
            sde = fetch_latest()
            tmp = tempfile.mkdtemp(prefix="sde-")
            print(f"Descargando SDE build {sde['buildNumber']}...")
            zip_path = download_zip(sde["buildNumber"], tmp)
        files = generate(zip_path, sde)
        write_all(files, args.out)
        print(f"SDE build {files['types.json']['sde']['buildNumber']} OK")
        return 0
    except (SdeError, OSError, ValueError, zipfile.BadZipFile) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    finally:
        if tmp:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
