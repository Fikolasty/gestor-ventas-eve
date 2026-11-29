"""Minimal independent EOS reference for the previously unobserved Moon boost phases.

Exactly the archived historical Hulk Moon T1 and three original support XMLs.
No product-domain code imported, no standalone Moon rerun, no Annex A rerun.
"""
import argparse
import csv
import hashlib
import json
import sys
from pathlib import Path
from xml.etree import ElementTree as ET


def sha256(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for parameter in ("pyfa", "db", "deps", "fits", "moon-reference", "output"):
        parser.add_argument("--" + parameter, required=True, type=Path)
    args = parser.parse_args()
    if args.output.exists():
        raise FileExistsError("Choose a fresh output directory; preserve evidence")
    sys.path[:0] = [str(args.pyfa.resolve()), str(args.deps.resolve())]
    from eos import config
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
    db_hash = sha256(args.db)
    archived = json.loads((args.moon_reference / "reference.json").read_text(encoding="utf-8"))
    case = next(case for case in archived["cases"] if case["variant"] == "hulk-moon-t1")
    miner_xml = args.moon_reference / "fits/hulk-moon-t1.xml"
    if sha256(miner_xml) != case["xml_sha256"]:
        raise ValueError("Historical miner XML hash changed")
    charges = ["Mining Laser Optimization Charge", "Mining Laser Efficiency Charge", "Mining Laser Field Enhancement Charge"]
    mindlink = "Mining Foreman Mindlink"
    paths = {name: args.fits / f"omega-{name}.xml" for name in ("porpoise-r2", "orca", "rorqual-r2")}
    slots = {FittingSlot.LOW: "low", FittingSlot.MED: "med", FittingSlot.HIGH: "hi", FittingSlot.RIG: "rig"}

    def build(path, support=False, core=False, overrides=None):
        node = ET.parse(path).getroot().find("fitting")
        fit = Fit(Ship(db.getItem(node.find("shipType").get("value"))), node.get("name"))
        fit.character = Character("Moon mixed", 5) if overrides else Character.getAll5()
        for skill, level in (overrides or {}).items():
            fit.character.getSkill(db.getItem(skill).ID).setLevel(level)
        fit.implantLocation = ImplantLocation.FIT
        fit.systemSecurity = FitSystemSecurity.NULLSEC
        fit.pilotSecurity = 0
        modules, drones = [], []
        mining_charges = iter(charges)
        shield_charges = iter(["Shield Harmonizing Charge", "Shield Extension Charge"])
        for item in node.findall("hardware"):
            name, slot = item.get("type"), item.get("slot")
            if slot == "cargo":
                continue
            if slot == "drone bay":
                drone = Drone(db.getItem(name))
                drone.amount = int(item.get("qty"))
                drone.amountActive = 0 if support else min(drone.amount, fit.character.getSkill(3436).level)
                fit.drones.append(drone)
                drone.owner = fit
                drones.append(drone)
            else:
                module = Module(db.getItem(name))
                fit.modules.append(module)
                module.owner = fit
                if module not in fit.modules:
                    raise ValueError(f"Rejected module: {name}")
                if "Strip Miner" in name:
                    module.state = FittingModuleState.ACTIVE
                elif support and name in ("Mining Foreman Burst II", "Shield Command Burst II"):
                    module.charge = db.getItem(next(mining_charges if name == "Mining Foreman Burst II" else shield_charges))
                    if not module.isValidCharge(module.charge):
                        raise ValueError("Charge rejected")
                    module.state = FittingModuleState.ACTIVE
                elif support and "Industrial Core" in name:
                    module.state = FittingModuleState.ACTIVE if core else FittingModuleState.ONLINE
                modules.append(module)
        if support:
            fit.implants.append(Implant(db.getItem(mindlink)))
        return fit, modules, drones

    def resources(fit, modules):
        attr = fit.ship.getModifiedItemAttr
        out = {"cpu": [fit.cpuUsed, attr("cpuOutput")], "pg": [fit.pgUsed, attr("powerOutput")],
               "calibration": [fit.calibrationUsed, attr("upgradeCapacity")],
               "drone_bay": [fit.droneBayUsed, attr("droneCapacity")],
               "bandwidth": [fit.droneBandwidthUsed, attr("droneBandwidth")],
               "drone_control": [fit.activeDrones, fit.character.getSkill(3436).level]}
        for slot, label in slots.items():
            used = fit.getSlotsUsed(slot.value)
            if used != sum(m.slot == slot.value for m in modules):
                raise ValueError("Slot accounting disagreement")
            out[label] = [used, fit.getNumSlots(slot)]
        return out

    def module_row(module, include_mining):
        row = {"name": module.item.name, "state": str(module.state),
               "charge": module.charge.name if module.charge else None,
               "charge_valid": module.isValidCharge(module.charge) if module.charge else None,
               "fits": module.fits(module.owner), "state_allowed": module.canHaveState(module.state) is True}
        if include_mining:
            attrs = {"duration_ms": "duration", "mining_amount": "miningAmount", "residue_probability": "miningWasteProbability",
                     "residue_multiplier": "miningWastedVolumeMultiplier", "critical_chance": "miningCritChance", "critical_bonus": "miningCritBonusYield"}
            row.update({name: module.getModifiedItemAttr(attribute) for name, attribute in attrs.items()})
            row.update({"yield_m3_s": module.getMiningYPS(), "drain_m3_s": module.getMiningDPS()})
        return row

    inputs = [(support, core, {}) for support in paths for core in (False, True)]
    inputs.append(("orca", True, {"Mining Precision": 4, "Drone Interfacing": 4}))
    results = []
    for support, core, overrides in inputs:
        row = {"variant": "moon-legacy-hulk-t1", "profile": "All 5", "skill_overrides": overrides,
               "support": support, "core_active": core, "booster_profile": {"defaultLevel": 5},
               "deploy": True, "charges": charges, "mindlink": mindlink, "status": "BLOCKED"}
        try:
            miner, modules, drones = build(miner_xml, overrides=overrides)
            booster, support_modules, _ = build(paths[support], support=True, core=core)
            db.save(booster)
            db.save(miner)
            miner.commandFitDict[booster.ID] = booster
            db.commit()
            miner.calculateModifiedAttributes()
            row["miner_resources"] = resources(miner, modules)
            row["support_resources"] = resources(booster, support_modules)
            row["modules"] = [module_row(m, "Strip Miner" in m.item.name) for m in modules]
            row["support_modules"] = [module_row(m, False) for m in support_modules]
            row["drones"] = [{"name": d.item.name, "count": d.amount, "active": d.amountActive,
                              "yield_m3_s": d.getMiningYPS(ignoreState=True) / d.amount,
                              "drain_m3_s": d.getMiningDPS(ignoreState=True) / d.amount} for d in drones]
            row["usable"] = all(used <= total + 1e-8 for resources_ in (row["miner_resources"], row["support_resources"]) for used, total in resources_.values()) and all(
                m["fits"] and m["state_allowed"] and (not m["charge"] or m["charge_valid"]) for m in row["modules"] + row["support_modules"])
            row["received_m3_h"] = 3600 * (sum(m.get("yield_m3_s", 0) for m in row["modules"]) + sum(d["active"] * d["yield_m3_s"] for d in row["drones"]))
            row["drain_m3_h"] = 3600 * (sum(m.get("drain_m3_s", 0) for m in row["modules"]) + sum(d["active"] * d["drain_m3_s"] for d in row["drones"]))
            row["status"] = "OBSERVED"
        except Exception as error:
            row["error"] = f"{type(error).__name__}: {error}"
        results.append(row)

    if db_hash != sha256(args.db):
        raise RuntimeError("Reference DB modified")
    output = {"reference_build": str(config.gamedata_version), "reference_pyfa": "2.70.1", "reference_db_sha256": db_hash,
              "source_xml_sha256": {"miner": sha256(miner_xml), **{name: sha256(path) for name, path in paths.items()}},
              "scope": "Six Moon boost phases, one eligible mixed miner; no standalone rerun", "results": results}
    args.output.mkdir(parents=True)
    (args.output / "reference.json").write_text(json.dumps(output, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    with (args.output / "reference.csv").open("w", encoding="utf-8", newline="") as handle:
        fields = ("variant", "profile", "support", "core_active", "status", "usable", "received_m3_h", "drain_m3_h", "error")
        writer = csv.DictWriter(handle, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(results)
    print(json.dumps([{k: row.get(k) for k in ("support", "core_active", "skill_overrides", "status", "usable", "error")} for row in results]))
    return int(any(row["status"] != "OBSERVED" or not row.get("usable") for row in results))


if __name__ == "__main__":
    sys.exit(main())
