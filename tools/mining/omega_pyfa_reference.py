"""Batch reference runner. Imports upstream Pyfa EOS; never imports Market Moves math."""
import argparse
import csv
import json
import math
import sys
from pathlib import Path
from xml.etree import ElementTree


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pyfa", type=Path, required=True)
    parser.add_argument("--db", type=Path, required=True)
    parser.add_argument("--deps", type=Path, required=True)
    parser.add_argument("--fits", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    sys.path[:0] = [str(args.pyfa.resolve()), str(args.deps.resolve())]
    from eos import config
    config.gamedata_connectionstring = "sqlite:///" + args.db.resolve().as_posix()
    config.saveddata_connectionstring = "sqlite:///:memory:"
    import eos.db as db
    from eos.const import FittingModuleState, ImplantLocation, FitSystemSecurity
    from eos.saveddata.character import Character
    from eos.saveddata.fit import Fit
    from eos.saveddata.ship import Ship
    from eos.saveddata.module import Module
    from eos.saveddata.drone import Drone
    from eos.saveddata.implant import Implant
    if str(config.gamedata_version) != "3724492":
        raise RuntimeError(f"Incorrect game data build: {config.gamedata_version}")
    variants = [
        "gas-basic", "gas-tech-ii", "gas-faction", "ice-basic", "ice-tech-ii-r2",
        "ice-faction", "porpoise-r2", "orca", "rorqual-r2",
    ]
    def build_fit(variant, core_active=False, load_bursts=False, level=5,
                  overrides=None, deploy=False, extra_implant=None, charge_set=None, mindlink=None):
            node = ElementTree.parse(args.fits / f"omega-{variant}.xml").getroot().find("fitting")
            fit = Fit(Ship(db.getItem(node.find("shipType").get("value"))), node.get("name"))
            fit.character = Character.getAll5() if level == 5 and not overrides else Character(f"Audit {variant} {level}", level)
            for skill, skill_level in (overrides or {}).items():
                fit.character.getSkill(skill).setLevel(skill_level)
            fit.implantLocation = ImplantLocation.FIT
            fit.systemSecurity = FitSystemSecurity.NULLSEC
            fit.pilotSecurity = 0
            modules, drones = [], []
            for item in node.findall("hardware"):
                name, slot = item.get("type"), item.get("slot")
                if slot == "cargo":
                    continue
                type_item = db.getItem(name)
                if type_item is None:
                    raise ValueError(f"Unknown item {name}")
                if slot == "drone bay":
                    drone = Drone(type_item)
                    drone.amount = int(item.get("qty"))
                    drone.amountActive = 0
                    if deploy and "Ice Harvesting Drone" in name:
                        drone.amountActive = min(1, drone.amount)
                    fit.drones.append(drone)
                    drone.owner = fit
                    drones.append(drone)
                else:
                    module = Module(type_item)
                    fit.modules.append(module)
                    module.owner = fit
                    if module not in fit.modules:
                        raise ValueError(f"Module rejected: {name}")
                    if "Harvester" in name or "Command Burst" in name or "Mining Foreman Burst" in name:
                        module.state = FittingModuleState.ACTIVE
                    modules.append(module)
            if variant == "ice-tech-ii-r2":
                implant = Implant(db.getItem(27143))
                fit.implants.append(implant)
            for implant_name in (extra_implant, mindlink):
                if implant_name:
                    fit.implants.append(Implant(db.getItem(implant_name)))
            if load_bursts:
                charges = iter(charge_set or ("Mining Laser Optimization Charge", "Mining Laser Efficiency Charge",
                                              "Mining Laser Field Enhancement Charge"))
                shield = iter(("Shield Harmonizing Charge", "Shield Extension Charge"))
                for module in modules:
                    name = module.item.name
                    if name == "Mining Foreman Burst II":
                        charge = db.getItem(next(charges))
                        if not module.isValidCharge(charge):
                            raise ValueError(f"Invalid charge {charge.name}")
                        module.charge = charge
                        module.state = FittingModuleState.ACTIVE
                    elif name == "Shield Command Burst II":
                        charge = db.getItem(next(shield))
                        if not module.isValidCharge(charge):
                            raise ValueError(f"Invalid charge {charge.name}")
                        module.charge = charge
                        module.state = FittingModuleState.ACTIVE
                    elif "Industrial Core" in name:
                        module.state = FittingModuleState.ACTIVE if core_active else FittingModuleState.ONLINE
            return fit, modules, drones

    def requirements(item):
        levels = {}
        def visit(current):
            for skill, level in current.requiredSkills.items():
                if level > levels.get(skill.ID, {}).get("level", 0):
                    levels[skill.ID] = {"id": skill.ID, "name": skill.name, "level": level}
                    visit(skill)
        visit(item)
        return sorted(levels.values(), key=lambda row: row["id"])

    def evaluate(variant, support=None, core_active=False, level=5, overrides=None, deploy=False,
                 extra_implant=None, charge_set=None, mindlink=None):
        row = {"variant": variant, "profile": f"All {level}", "support": support,
               "core_active": core_active, "status": "BLOCKED", "skill_overrides": overrides or {},
               "deploy": deploy, "implant": extra_implant, "mindlink": mindlink, "charges": charge_set}
        try:
            fit, modules, drones = build_fit(variant, level=level, overrides=overrides,
                                             deploy=deploy, extra_implant=extra_implant)
            if support:
                booster, support_modules, _ = build_fit(support, core_active, True, charge_set=charge_set, mindlink=mindlink)
                db.save(booster)
                db.save(fit)
                fit.commandFitDict[booster.ID] = booster
                db.commit()
            fit.calculateModifiedAttributes()
            attr = fit.ship.getModifiedItemAttr
            required_items = [fit.ship.item, *[m.item for m in modules], *[d.item for d in drones]]
            required_items.extend(implant.item for implant in fit.implants)
            required = {}
            for item in required_items:
                for entry in requirements(item):
                    if entry["level"] > required.get(entry["id"], {}).get("level", 0):
                        required[entry["id"]] = entry
            missing = {key: entry for key, entry in required.items()
                       if entry["level"] > fit.character.getSkill(entry["id"]).level}
            row.update({
                "cpu_used": fit.cpuUsed, "cpu_total": attr("cpuOutput"),
                "pg_used": fit.pgUsed, "pg_total": attr("powerOutput"),
                "calibration_used": fit.calibrationUsed, "calibration_total": attr("upgradeCapacity"),
                "drone_bay_used": fit.droneBayUsed, "drone_bay_total": attr("droneCapacity"),
                "hull_requirements": requirements(fit.ship.item),
                "unmet_requirements": sorted(missing.values(), key=lambda entry: entry["id"]),
                "all_requirements": sorted(required.values(), key=lambda entry: entry["id"]),
                "eligible_skills": not missing,
                "drone_bandwidth_used": fit.droneBandwidthUsed,
                "drone_bandwidth_total": attr("droneBandwidth"),
                "modules": [{"name": m.item.name, "state": str(m.state),
                             "requirements": requirements(m.item), "fits": m.fits(fit),
                             "state_allowed": m.canHaveState(m.state) is True,
                             "duration_ms": m.getModifiedItemAttr("duration"),
                             "residue_probability": m.getModifiedItemAttr("miningWasteProbability"),
                             "residue_multiplier": m.getModifiedItemAttr("miningWastedVolumeMultiplier"),
                             "critical_chance": m.getModifiedItemAttr("miningCritChance"),
                             "critical_bonus": m.getModifiedItemAttr("miningCritBonusYield"),
                             "yield_m3_s": m.getMiningYPS(), "drain_m3_s": m.getMiningDPS()}
                            for m in modules],
                "drones": [{"name": d.item.name, "count": d.amount, "active": d.amountActive,
                            "yield_m3_s": d.getMiningYPS(ignoreState=True),
                            "drain_m3_s": d.getMiningDPS(ignoreState=True)} for d in drones],
                "status": "OBSERVED",
            })
            if support:
                support_attr = booster.ship.getModifiedItemAttr
                row["support_resources"] = {
                    "cpu_used": booster.cpuUsed, "cpu_total": support_attr("cpuOutput"),
                    "pg_used": booster.pgUsed, "pg_total": support_attr("powerOutput"),
                    "calibration_used": booster.calibrationUsed, "calibration_total": support_attr("upgradeCapacity"),
                    "drone_bay_used": booster.droneBayUsed, "drone_bay_total": support_attr("droneCapacity"),
                }
                row["support_implants"] = [implant.item.name for implant in booster.implants]
                row["support_modules"] = [
                    {"name": m.item.name, "state": str(m.state), "charge": m.charge.name if m.charge else None,
                     "charge_valid": m.isValidCharge(m.charge) if m.charge else None,
                     "state_allowed": m.canHaveState(m.state) is True, "fits": m.fits(booster)}
                    for m in support_modules
                ]
                row["support_checks"] = {
                    "capacity": all(row["support_resources"][key+"_used"] <= row["support_resources"][key+"_total"]
                                    for key in ("cpu", "pg", "calibration", "drone_bay")),
                    "activation": all(m["state_allowed"] and m["fits"] for m in row["support_modules"]),
                    "charges": all(m["charge_valid"] is True for m in row["support_modules"] if m["charge"]),
                }
        except Exception as exc:
            row["error"] = f"{type(exc).__name__}: {exc}"
        return row
    results = [evaluate(variant) for variant in variants]
    for support in ("porpoise-r2", "orca", "rorqual-r2"):
        for core in (False, True):
            for variant in variants[:6]:
                results.append(evaluate(variant, support, core))
    for level in (0, 4):
        results.extend(evaluate(variant, level=level) for variant in variants)
    for variant in variants[:6]:
        results.append(evaluate(variant, overrides={"Mining Barge": 4, "Exhumers": 4}))
    for variant in ("ice-basic", "ice-tech-ii-r2", "ice-faction"):
        results.append(evaluate(variant, deploy=True))
        results.append(evaluate(variant, deploy=True, extra_implant="Inherent Implants 'Yeti' Ice Harvesting IH-1005"))
    for support in ("porpoise-r2", "orca", "rorqual-r2"):
        for core in (False, True):
            for mindlink in ("Mining Foreman Mindlink", "ORE Mining Director Mindlink"):
                results.append(evaluate("gas-tech-ii", support, core, mindlink=mindlink))
            results.append(evaluate("gas-tech-ii", support, core, charge_set=[
                "Mining Laser Optimization Charge", "Mining Laser Efficiency Charge", "Mining Equipment Preservation Charge"]))
    for variant in variants[:3]:
        for suffix in ("801", "803", "805"):
            results.append(evaluate(variant, extra_implant=f"Eifyr and Co. 'Alchemist' Gas Harvesting GH-{suffix}"))
    pilot_requirements = results[1].get("all_requirements", [])
    if pilot_requirements:
        minimum = {entry["name"]: entry["level"] for entry in pilot_requirements}
        results.append(evaluate("gas-tech-ii", level=0, overrides=minimum))
    args.output.mkdir(parents=True, exist_ok=True)
    pilot = results[1]
    calibration = []
    if pilot["status"] == "OBSERVED":
        for key, expected, tolerance in (
            ("cpu_used", 320, .05), ("cpu_total", 387.5, .05),
            ("pg_used", 68, .05), ("pg_total", 137.5, .05),
            ("calibration_used", 150, 0), ("drone_bay_used", 50, 0),
        ):
            observed = pilot[key]
            calibration.append({"metric": key, "expected": expected, "observed": observed,
                                "tolerance": tolerance, "pass": math.isclose(observed, expected, rel_tol=0, abs_tol=tolerance)})
        harvesters = [m for m in pilot["modules"] if m["name"] == "Gas Cloud Harvester II"]
        calibration.append({"metric": "harvester_count", "expected": 2, "observed": len(harvesters),
                            "tolerance": 0, "pass": len(harvesters) == 2})
        for index, module in enumerate(harvesters):
            for key, expected, tolerance in (
                ("duration_ms", 40460, .01), ("yield_m3_s", 2.47158, .000005),
                ("drain_m3_s", 3.31191, .000005), ("residue_probability", 34, 0),
                ("residue_multiplier", 1, 0),
            ):
                observed = module[key]
                calibration.append({"metric": f"harvester_{index + 1}.{key}", "expected": expected,
                                    "observed": observed, "tolerance": tolerance,
                                    "pass": math.isclose(observed, expected, rel_tol=0, abs_tol=tolerance)})
    report = {"engine": "Pyfa EOS v2.70.1", "sde_build": config.gamedata_version,
              "note": "OBSERVED is execution, not certification. Ineligible profiles are diagnostic only.", "fits": results}
    report["pilot_calibration"] = calibration
    (args.output / "reference.json").write_text(json.dumps(report, indent=2, default=str), encoding="utf-8")
    keys = ["variant", "profile", "support", "core_active", "status", "eligible_skills", "cpu_used", "cpu_total", "pg_used", "pg_total",
            "calibration_used", "calibration_total", "drone_bay_used", "drone_bay_total", "error"]
    with (args.output / "reference.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=keys, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(results)
    with (args.output / "modules.csv").open("w", newline="", encoding="utf-8") as handle:
        fields = ["variant", "profile", "support", "core_active", "name", "state", "fits", "state_allowed",
                  "duration_ms", "yield_m3_s", "drain_m3_s", "residue_probability", "residue_multiplier",
                  "critical_chance", "critical_bonus"]
        writer = csv.DictWriter(handle, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        for row in results:
            for module in row.get("modules", []):
                writer.writerow({**{key: row[key] for key in fields[:4]}, **module})
    print(json.dumps([{"variant": row["variant"], "status": row["status"], "error": row.get("error")}
                      for row in results], indent=2))
    return 1 if (any(row["status"] == "BLOCKED" for row in results) or
                 not calibration or not all(check["pass"] for check in calibration)) else 0


if __name__ == "__main__":
    raise SystemExit(main())
