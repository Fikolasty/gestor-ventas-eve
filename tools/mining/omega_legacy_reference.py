"""Incremental T03 reference: exact historical Barge mining loadouts in Pyfa EOS.

Reads repository MINE.fits/rows. No product Dogma import, no invented equipment,
no alteration of previous Annex A evidence. Default scope: six T1 starters.
"""
import argparse
import csv
import hashlib
import json
import sys
from pathlib import Path
from xml.etree import ElementTree as ET


SHIPS = ("Covetor", "Retriever", "Procurer")
MATERIALS = ("gas", "ice")


def sha256(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pyfa", type=Path, required=True)
    parser.add_argument("--db", type=Path, required=True)
    parser.add_argument("--deps", type=Path, required=True)
    parser.add_argument("--source", type=Path, default=Path("src/mining_data.js"))
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--tier", choices=("T1", "T2", "Faction"), default="T1")
    parser.add_argument("--group", choices=("barge", "destination", "all", "nonhulk"), default="barge",
                        help="destination validates only historical Skiff/Mackinaw; nonhulk includes them and three barges, without repeating Hulk Annex A")
    parser.add_argument("--material", choices=("gas", "ice", "moon"), default=None,
                        help="explicit new reference scope; omitted preserves original gas/ice run")
    parser.add_argument("--moon-implants", action="store_true",
                        help="observe All V with both documented historical Moon Ore implants")
    args = parser.parse_args()
    if args.output.exists():
        raise FileExistsError("Evidence is append-only: choose a new output directory")
    source_text = args.source.read_text(encoding="utf-8")
    legacy = json.loads(source_text.split("const MINE=", 1)[1].strip().removesuffix(";"))
    sys.path[:0] = [str(args.pyfa.resolve()), str(args.deps.resolve())]
    from eos import config
    db_hash = sha256(args.db)
    config.gamedata_connectionstring = "sqlite:///" + args.db.resolve().as_posix()
    config.saveddata_connectionstring = "sqlite:///:memory:"
    import eos.db as db
    from eos.const import FittingModuleState, FittingSlot, ImplantLocation, FitSystemSecurity
    from eos.saveddata.character import Character
    from eos.saveddata.fit import Fit
    from eos.saveddata.ship import Ship
    from eos.saveddata.module import Module
    from eos.saveddata.drone import Drone
    from eos.saveddata.implant import Implant
    if str(config.gamedata_version) != "3724492":
        raise RuntimeError("Expected SDE 3724492")

    args.output.mkdir(parents=True)
    fit_dir = args.output / "fits"
    fit_dir.mkdir()
    slot_labels = {FittingSlot.LOW: "low", FittingSlot.MED: "med",
                   FittingSlot.HIGH: "hi", FittingSlot.RIG: "rig"}
    harvester_ids = {60313, 60314, 60315, 16278, 22229, 28752, 17482, 28754}
    drone_ids = {43699, 43700, 10246, 10250, 43694}
    materials = (args.material,) if args.material else MATERIALS
    hulls = SHIPS if args.group == "barge" else (
        ("Skiff", "Mackinaw", "Hulk") + SHIPS if args.group == "all" else
        ("Skiff", "Mackinaw") + SHIPS if args.group == "nonhulk" else ("Skiff", "Mackinaw"))
    if args.moon_implants and materials != ("moon",):
        raise ValueError("--moon-implants requires --material moon")
    cases = []
    for material in materials:
        for hull in hulls:
            key = f"5|{material}|{args.tier}|{hull}"
            items = legacy["fits"][key]
            variant = f"{hull.lower()}-{material}-{args.tier.lower()}"
            fitting_xml = ET.Element("fittings")
            fitting = ET.SubElement(fitting_xml, "fitting", name=f"Historical {variant}")
            ET.SubElement(fitting, "description", value=f"Exact MINE.fits[{key}], legacy build {legacy['build']}; empty slots intentionally omitted.")
            ET.SubElement(fitting, "shipType", value=hull)
            counters = {slot: 0 for slot in slot_labels}
            eft_groups = {slot: [] for slot in slot_labels}
            eft_drones = []
            extracted = []
            hull_id = items[0][0]
            if items[0][1] != 1 or db.getItem(hull_id).name != hull:
                raise ValueError(f"Unexpected hull source: {key}")
            for item_id, qty in items[1:]:
                item = db.getItem(item_id)
                if item is None or item.name != legacy["names"][str(item_id)]:
                    raise ValueError(f"Unknown or renamed historical item {item_id}")
                if item_id in drone_ids:
                    ET.SubElement(fitting, "hardware", slot="drone bay", type=item.name, qty=str(qty))
                    eft_drones.append(f"{item.name} x{qty}")
                    extracted.append({"id": item_id, "name": item.name, "slot": "drone bay", "quantity": qty})
                else:
                    module = Module(item)
                    slot = module.slot
                    if slot not in slot_labels:
                        raise ValueError(f"Unknown slot for {item_id}")
                    for _ in range(qty):
                        ET.SubElement(fitting, "hardware", slot=f"{slot_labels[slot]} slot {counters[slot]}", type=item.name)
                        counters[slot] += 1
                        eft_groups[slot].append(item.name)
                    extracted.append({"id": item_id, "name": item.name, "slot": slot_labels[slot], "quantity": qty})
            ET.indent(fitting_xml, space="  ")
            xml_path = fit_dir / f"{variant}.xml"
            ET.ElementTree(fitting_xml).write(xml_path, encoding="utf-8", xml_declaration=True)
            blocks = ["\n".join(eft_groups[s]) for s in (FittingSlot.LOW, FittingSlot.MED, FittingSlot.HIGH, FittingSlot.RIG)]
            eft_path = fit_dir / f"{variant}.eft"
            eft_path.write_text(f"[{hull}, Historical {variant}]\n\n" + "\n\n".join(blocks + ["\n".join(eft_drones)]).rstrip() + "\n", encoding="utf-8")
            historical = next(dict(zip(legacy["cols"], row)) for row in legacy["rows"]
                              if row[:6] == ["", 5, 0, material, args.tier, hull])
            optional_implants = ([{"id": item_id, "name": db.getItem(item_id).name}
                                  for item_id in legacy["impl"]["moon"]]
                                 if material == "moon" and args.moon_implants else [])
            if any(item["name"] != legacy["names"][str(item["id"])] for item in optional_implants):
                raise ValueError("Historical Moon Ore implant ID/name mismatch")
            cases.append({"variant": variant, "hull": hull, "hull_id": hull_id, "key": key,
                          "material": material, "items": items, "placement": extracted,
                          "charges": [], "optional_implants": optional_implants,
                          "historical_row": historical, "xml_sha256": sha256(xml_path), "eft_sha256": sha256(eft_path)})

    def requirements(items):
        levels = {}
        def visit(item):
            for skill, level in item.requiredSkills.items():
                if level > levels.get(skill.ID, {}).get("level", 0):
                    levels[skill.ID] = {"id": skill.ID, "name": skill.name, "level": level}
                    visit(skill)
        for item in items:
            visit(item)
        return sorted(levels.values(), key=lambda row: row["id"])

    def evaluate(case, minimum=False, cpu_level=None, use_implants=False):
        profile = "minimum" if minimum else "All 5"
        if cpu_level is not None:
            profile += f" + CPU Management {cpu_level}"
        if use_implants:
            profile += " + historical moon implants"
        row = {"variant": case["variant"], "profile": profile, "status": "BLOCKED"}
        try:
            fit = Fit(Ship(db.getItem(case["hull_id"])), case["variant"])
            fit.implantLocation = ImplantLocation.FIT
            fit.systemSecurity = FitSystemSecurity.NULLSEC
            fit.pilotSecurity = 0
            implants = case["optional_implants"] if use_implants else []
            reqs = requirements([db.getItem(item_id) for item_id, _ in case["items"]] +
                                [db.getItem(item["id"]) for item in implants])
            fit.character = Character(case["variant"] + " minimum", 0) if minimum else Character.getAll5()
            if minimum:
                for req in reqs:
                    fit.character.getSkill(req["id"]).setLevel(req["level"])
                if cpu_level is not None:
                    fit.character.getSkill(3426).setLevel(cpu_level)
                    row["skill_overrides"] = {"CPU Management": cpu_level}
            modules, drones = [], []
            for item in case["placement"]:
                obj = db.getItem(item["id"])
                if item["slot"] == "drone bay":
                    drone = Drone(obj)
                    drone.amount = item["quantity"]
                    if case["material"] == "moon":
                        # Moon Ore mining drones consume one active drone slot each. Deploy
                        # no more than the fit's original drone quantity and Drones level;
                        # independently check the fitting's bandwidth after EOS evaluates.
                        drone.amountActive = min(drone.amount, fit.character.getSkill(3436).level)
                    else:
                        drone.amountActive = min(1, drone.amount)
                    fit.drones.append(drone)
                    drone.owner = fit
                    drones.append(drone)
                else:
                    for _ in range(item["quantity"]):
                        module = Module(obj)
                        fit.modules.append(module)
                        module.owner = fit
                        if module not in fit.modules:
                            raise ValueError(f"EOS rejected {item['name']}")
                        if item["id"] in harvester_ids:
                            module.state = FittingModuleState.ACTIVE
                        modules.append(module)
            for item in implants:
                fit.implants.append(Implant(db.getItem(item["id"])))
            fit.calculateModifiedAttributes()
            attr = fit.ship.getModifiedItemAttr
            # Module.calculateSlot() returns IntEnum.value (plain int), whereas
            # Fit.getSlotsUsed compares identity. Pass the native numeric
            # slot and corroborate by counting the placed modules.
            slots = {label: {"used": fit.getSlotsUsed(slot.value), "total": fit.getNumSlots(slot),
                             "module_count": sum(m.slot == slot.value for m in modules)}
                     for slot, label in slot_labels.items()}
            if any(x["used"] != x["module_count"] for x in slots.values()):
                raise ValueError("Slot accounting disagreement")
            unused = [req for req in reqs if fit.character.getSkill(req["id"]).level < req["level"]]
            row.update({"requirements": reqs, "unmet_requirements": unused, "eligible_skills": not unused,
                        "implants": implants, "charges": [],
                        "cpu": {"used": fit.cpuUsed, "total": attr("cpuOutput")},
                        "pg": {"used": fit.pgUsed, "total": attr("powerOutput")},
                        "calibration": {"used": fit.calibrationUsed, "total": attr("upgradeCapacity")},
                        "drone_bay": {"used": fit.droneBayUsed, "total": attr("droneCapacity")},
                        "bandwidth": {"used": fit.droneBandwidthUsed, "total": attr("droneBandwidth")},
                        "drone_control": {"used": fit.activeDrones, "total": fit.character.getSkill(3436).level},
                        "slots": slots})
            row["modules"] = [{"id": m.item.ID, "name": m.item.name, "slot": slot_labels[m.slot], "state": str(m.state),
                "fits": m.fits(fit), "state_allowed": m.canHaveState(m.state) is True,
                "duration_ms": m.getModifiedItemAttr("duration"), "mining_amount": m.getModifiedItemAttr("miningAmount"),
                "residue_probability": m.getModifiedItemAttr("miningWasteProbability"),
                "residue_multiplier": m.getModifiedItemAttr("miningWastedVolumeMultiplier"),
                "critical_chance": m.getModifiedItemAttr("miningCritChance"),
                "critical_bonus": m.getModifiedItemAttr("miningCritBonusYield"),
                "yield_m3_s": m.getMiningYPS(), "drain_m3_s": m.getMiningDPS()} for m in modules]
            # EOS Drone.__calculateMining multiplies by d.amount (stack size),
            # NOT d.amountActive. Normalize to a per-drone rate before
            # multiplying by actual deployed count; retain the raw EOS stack
            # values to make the conversion auditable.
            row["drones"] = [{"id": d.item.ID, "name": d.item.name, "count": d.amount, "active": d.amountActive,
                              "yield_m3_s": d.getMiningYPS(ignoreState=True) / d.amount,
                              "drain_m3_s": d.getMiningDPS(ignoreState=True) / d.amount,
                              "eos_stack_yield_m3_s": d.getMiningYPS(ignoreState=True),
                              "eos_stack_drain_m3_s": d.getMiningDPS(ignoreState=True)}
                             for d in drones]
            resource_keys = ("cpu", "pg", "calibration", "drone_bay", "bandwidth", "drone_control") if case["material"] == "moon" else ("cpu", "pg", "calibration", "drone_bay", "bandwidth")
            resources = [row[x] for x in resource_keys] + list(slots.values())
            row["capacity_ok"] = all(x["used"] <= x["total"] + 1e-8 for x in resources)
            row["activation_ok"] = all(m["fits"] and m["state_allowed"] for m in row["modules"])
            row["usable"] = row["capacity_ok"] and row["activation_ok"] and row["eligible_skills"]
            row["received_m3_h"] = 3600 * (sum(m["yield_m3_s"] for m in row["modules"]) +
                                sum(d["active"] * d["yield_m3_s"] for d in row["drones"]))
            row["drain_m3_h"] = 3600 * (sum(m["drain_m3_s"] for m in row["modules"]) +
                             sum(d["active"] * d["drain_m3_s"] for d in row["drones"]))
            matching_history = (next(dict(zip(legacy["cols"], old)) for old in legacy["rows"]
                                 if old[:6] == ["", 5, 1, case["material"], args.tier, case["hull"]])
                                if use_implants else case["historical_row"])
            row["historical_m3_h_difference"] = row["received_m3_h"] - matching_history["tot"] if not minimum else None
            if case["material"] == "moon":
                row["historical_row"] = matching_history if not minimum else None
            row["status"] = "OBSERVED"
        except Exception as exc:
            row["error"] = f"{type(exc).__name__}: {exc}"
        return row

    results = [evaluate(case, minimum) for case in cases for minimum in (False, True)]
    if args.moon_implants:
        results.extend(evaluate(case, use_implants=True) for case in cases)
    if args.tier == "T1" and args.group == "barge" and args.material != "moon":
        # Barge-ice qualification can be blocked by fitting CPU even when
        # all published minimum skill requirements have been fulfilled.
        # Observe exact additional CPU thresholds, not a substitute module.
        for case in cases:
            if case["variant"] == "covetor-ice-t1":
                results.extend(evaluate(case, True, lvl) for lvl in (3, 4))
            elif case["variant"] == "retriever-ice-t1":
                results.append(evaluate(case, True, 2))
    if sha256(args.db) != db_hash:
        raise RuntimeError("Reference DB changed")
    manifest = {"source": str(args.source), "source_sha256": sha256(args.source), "historical_build": legacy["build"],
                "reference_build": str(config.gamedata_version), "reference_pyfa": "2.70.1",
                "reference_db_sha256": db_hash,
                "scope": (f"historical {args.material or 'gas/ice'} {args.group} {args.tier} only, no Annex A rerun"),
                "caveat": "OBSERVED is independent reference output, not product equivalence or G08 certification. Historical fits contain only recorded performance modules; omitted slots remain empty.",
                "cases": cases, "results": results}
    (args.output / "reference.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False, allow_nan=False)+"\n", encoding="utf-8")
    columns = ["variant", "profile", "status", "capacity_ok", "activation_ok", "eligible_skills", "usable",
               "cpu_used", "cpu_total", "pg_used", "pg_total", "calibration_used", "calibration_total",
               "received_m3_h", "drain_m3_h", "historical_m3_h_difference", "error"]
    with (args.output / "reference.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns)
        writer.writeheader()
        for row in results:
            data = {key: row.get(key) for key in columns}
            for key in ("cpu", "pg", "calibration"):
                for attr in ("used", "total"):
                    data[f"{key}_{attr}"] = row.get(key, {}).get(attr)
            writer.writerow(data)
    print(json.dumps({"fixtures": len(cases), "observed": sum(r["status"]=="OBSERVED" for r in results),
                      "blocked": sum(r["status"]=="BLOCKED" for r in results),
                      "usable": sum(r.get("usable", False) for r in results)}))
    return int(any(r["status"] != "OBSERVED" for r in results))


if __name__ == "__main__":
    sys.exit(main())
