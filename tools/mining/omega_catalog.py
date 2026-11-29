"""Generate the local Omega catalog using Pyfa's versioned SDE, not EOS results."""
import argparse
import hashlib
import json
from pathlib import Path
from xml.etree import ElementTree


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fits", type=Path, required=True)
    parser.add_argument("--legacy-starters", type=Path)
    parser.add_argument("--legacy-destinations", type=Path)
    parser.add_argument("--legacy-reference", action="append", type=Path, default=[])
    parser.add_argument("--moon-reference", action="append", type=Path, default=[])
    args = parser.parse_args()
    from sde import tattrs, name2id, name, aname, types
    variants = {
        "gas-basic": "Gas Cloud Harvester I", "gas-tech-ii": "Gas Cloud Harvester II",
        "gas-faction": "ORE Gas Cloud Harvester", "ice-basic": "Ice Harvester I",
        "ice-tech-ii-r2": "Ice Harvester II", "ice-faction": "ORE Ice Harvester",
    }
    fit_paths = {key: args.fits / f"omega-{key}.xml" for key in (*variants, "porpoise-r2", "orca", "rorqual-r2")}
    legacy_keys = set()
    capacity_floors = {}
    expanded_references = [*args.moon_reference, *args.legacy_reference]
    for directory in (args.legacy_starters, args.legacy_destinations, *expanded_references):
        if directory is None:
            continue
        evidence = json.loads((directory / "reference.json").read_text(encoding="utf-8"))
        if str(evidence["reference_build"]) != "3724492":
            raise ValueError("Legacy reference build mismatch")
        for case in evidence["cases"]:
            variant = case["variant"]
            observed = [row for row in evidence["results"] if row["variant"] == variant and row["status"] == "OBSERVED" and row["usable"]]
            expanded = directory in expanded_references
            minimum_valid = any(row["profile"].startswith("minimum") for row in observed)
            if not any(row["profile"] == "All 5" for row in observed) or (not expanded and not minimum_valid):
                continue
            tier = variant.rsplit("-", 1)[1] if expanded else "t1"
            key = case["material"] + "-legacy-" + case["hull"].lower() + "-" + tier
            path = directory / "fits" / (variant + ".xml")
            if expanded and hashlib.sha256(path.read_bytes()).hexdigest() != case["xml_sha256"]:
                raise ValueError(f"Archived fit XML hash mismatch: {variant}")
            node = ElementTree.parse(path).getroot().find("fitting")
            module = next(item.get("type") for item in node.findall("hardware") if item.get("slot", "").startswith("hi slot") and ("Harvester" in item.get("type", "") or "Strip Miner" in item.get("type", "")))
            variants[key] = module
            fit_paths[key] = path
            legacy_keys.add(key)
            if expanded and not minimum_valid:
                minimum = [row for row in evidence["results"] if row["variant"] == variant and
                           row["profile"] == "minimum" and row["status"] == "OBSERVED"]
                if len(minimum) != 1:
                    raise ValueError(f"A minimum profile observation is required: {variant}")
                minimum = minimum[0]
                non_cpu_resources = [minimum[key] for key in ("pg", "calibration", "drone_bay", "bandwidth")]
                non_cpu_resources += list(minimum["slots"].values())
                if not (minimum["eligible_skills"] and minimum["activation_ok"] and
                        minimum["cpu"]["used"] > minimum["cpu"]["total"] + 1e-8 and
                        all(resource["used"] <= resource["total"] + 1e-8 for resource in non_cpu_resources)):
                    raise ValueError(f"Unresolved capacity profile cannot be conservatively admitted: {variant}")
                # Admit only the capacity envelope at/above the observed All V
                # values for the three CPU-affecting skills. Mixed combinations
                # that might fit are intentionally not inferred from EOS output.
                capacity_floors[key] = {"CPU Management": 5, "Mining Upgrades": 5, "Drones Rigging": 5}
    attrs = lambda item: tattrs(name2id[item])
    def requirements(items):
        result = {}
        def visit(item):
            for index in range(1, 7):
                data = attrs(item)
                skill_id = data.get(f"requiredSkill{index}")
                if not skill_id:
                    continue
                skill = name(int(skill_id))
                level = int(data[f"requiredSkill{index}Level"])
                if level > result.get(skill, 0):
                    result[skill] = level
                    visit(skill)
        for item in items:
            visit(item)
        return dict(sorted(result.items()))
    catalog = {"build": 3724492, "variants": {}, "support": {}, "implants": {}}
    catalog["skillEffects"] = {
        "Ice Harvesting": {"iceHarvestCycleBonus": attrs("Ice Harvesting")["iceHarvestCycleBonus"]},
        "Mining Precision": {"miningCritChanceBonus": attrs("Mining Precision")["miningCritChanceBonus"]},
        "Mining Exploitation": {"miningCritBonusYieldBonus": attrs("Mining Exploitation")["miningCritBonusYieldBonus"]},
    }
    for skill in ("Mining", "Astrogeology"):
        catalog["skillEffects"][skill] = {"miningAmountBonus": attrs(skill)["miningAmountBonus"]}
    for variant, module in variants.items():
        ice = variant.startswith("ice")
        moon = variant.startswith("moon")
        raw = attrs(module)
        entry = {
            "duration": raw["duration"], "amount": raw["miningAmount"],
            "waste": raw["miningWasteProbability"], "wasteMultiplier": raw["miningWastedVolumeMultiplier"],
            "crit": raw.get("miningCritChance", 0), "critBonus": raw.get("miningCritBonusYield", 0),
        }
        node = ElementTree.parse(fit_paths[variant]).getroot().find("fitting")
        hull_name = node.find("shipType").get("value")
        hull = attrs(hull_name)
        entry["hull"] = [
            hull.get("shipRoleBonusIceHarvestingDuration" if ice else "shipRoleBonusGasHarvesterDuration", 0),
            hull.get("miningBargeBonusIceHarvestingDuration" if ice else "miningBargeBonusGasHarvestingDuration", 0),
            hull.get("exhumersBonusIceHarvestingDuration" if ice else "exhumersBonusGasHarvestingDuration", 0),
        ]
        if moon:
            entry["hull"] = [hull.get("shipRoleBonusOreMiningDuration", 0), 0,
                             hull.get("exhumersBonusOreMiningDuration", 0)]
            entry["hullAmount"] = [hull.get("shipRoleBonusOreMiningYield", 0),
                                   hull.get("miningBargeBonusOreMiningYield", 0),
                                   hull.get("exhumersBonusOreMiningYield", 0)]
        if ice or moon:
            chip_name = next(item.get("type") for item in node.findall("hardware") if "Mining Survey Chipset" in item.get("type", ""))
            chip = attrs(chip_name)
            entry["chip"] = chip["miningCritChanceBonus"] / 100
            entry["chipExtra"] = chip["miningCritBonusYieldBonus"] / 100
            entry["chipWaste"] = -chip["miningWasteProbabilityBonus"] / 100
            upgrade_kind = "Mining Laser Upgrade" if moon else "Ice Harvester Upgrade"
            upgrade_name = next(item.get("type") for item in node.findall("hardware") if upgrade_kind in item.get("type", ""))
            entry["upgrade"] = attrs(upgrade_name)["miningAmountBonus"] / 100 if moon else -attrs(upgrade_name)["iceHarvestCycleBonus"] / 100
            entry["rig"] = 1
            entry["droneCycleFactor"] = 1
            for item in node.findall("hardware"):
                if item.get("slot", "").startswith("rig"):
                    entry["rig"] *= 1 + attrs(item.get("type")).get("iceHarvestCycleBonus", 0) / 100
                    if 'Drone Mining Augmentor' in item.get('type', ''):
                        if moon:
                            entry["droneAmountFactor"] = entry.get("droneAmountFactor", 1) * (1 + attrs(item.get("type"))["miningAmountBonus"] / 100)
                        else:
                            entry["droneCycleFactor"] *= 1 + attrs(item.get("type"))["rofBonus"] / 100
        entry["harvesterCount"] = sum(1 for item in node.findall("hardware") if item.get("type") == module)
        entry["upgradeCount"] = sum(1 for item in node.findall("hardware") if ("Mining Laser Upgrade" if moon else "Ice Harvester Upgrade") in item.get("type", ""))
        entry["droneName"] = next((item.get("type") for item in node.findall("hardware")
                                   if item.get("slot") == "drone bay" and "Ice Harvesting Drone" in item.get("type", "")), None)
        entry["hullName"] = hull_name
        entry["legacyPerformance"] = variant in legacy_keys
        if moon:
            drone = next(item for item in node.findall("hardware") if item.get("slot") == "drone bay")
            entry["droneName"] = drone.get("type")
            entry["droneCount"] = int(drone.get("qty"))
            entry["droneBandwidthLimit"] = int(hull["droneBandwidth"] // attrs(entry["droneName"])["droneBandwidthUsed"])
        items = [hull_name] + [item.get("type") for item in node.findall("hardware") if item.get("slot") != "cargo"]
        if variant == "ice-tech-ii-r2":
            items.append("Zainou 'Gypsy' CPU Management EE-601")
        entry["requirements"] = requirements(items)
        if variant in ("ice-legacy-covetor-t1", "ice-legacy-retriever-t1"):
            entry["requirements"]["CPU Management"] = 4 if "covetor" in variant else 2
        if variant in capacity_floors:
            entry["capacityFloor"] = capacity_floors[variant]
            for skill, level in {**requirements(capacity_floors[variant]), **capacity_floors[variant]}.items():
                entry["requirements"][skill] = max(entry["requirements"].get(skill, 0), level)
        catalog["variants"][variant] = entry
    for key, hull, core, bonus in (("porpoise-r2", "Porpoise", "Medium", "shipBonusICS2"),
                                    ("orca", "Orca", "Large", "shipBonusICS2"),
                                    ("rorqual-r2", "Rorqual", "Capital", "shipBonusORECapital2")):
        node = ElementTree.parse(fit_paths[key]).getroot().find("fitting")
        items = [hull] + [item.get("type") for item in node.findall("hardware") if item.get("slot") != "cargo"]
        catalog["support"][key] = {
            "hull": attrs(hull)[bonus],
            "core": attrs(core + " Industrial Core II")["industrialCoreBonusMiningBurstStrength"],
            "skill": "Capital Industrial Ships" if hull == "Rorqual" else "Industrial Command Ships",
            "requirements": requirements(items),
        }
    for suffix in ("801", "803", "805"):
        item = f"Eifyr and Co. 'Alchemist' Gas Harvesting GH-{suffix}"
        catalog["implants"][item] = {"family": "gas", "duration": 1 + attrs(item)["durationBonus"] / 100, "requirements": requirements([item])}
    item = "Inherent Implants 'Yeti' Ice Harvesting IH-1005"
    catalog["implants"][item] = {"family": "ice", "duration": 1 + attrs(item)["iceHarvestCycleBonus"] / 100, "requirements": requirements([item])}
    moon_implants = ("Inherent Implants 'Highwall' Mining MX-1005", "Michi's Excavation Augmentor")
    for item in moon_implants:
        catalog["implants"][item] = {"family": "moon", "amount": 1 + attrs(item)["miningAmountBonus"] / 100, "requirements": requirements([item])}
    catalog["bonus"] = {
        "burst": attrs("Mining Foreman Burst II")["warfareBuff1Value"],
        "director": attrs("Mining Director")["commandStrengthBonus"],
        "mindlink": attrs("Mining Foreman Mindlink")["mindlinkBonus"],
        "optimization": attrs("Mining Laser Optimization Charge")["warfareBuff1Multiplier"],
        "efficiency": attrs("Mining Laser Efficiency Charge")["warfareBuff3Multiplier"],
        "critical": attrs("Mining Laser Efficiency Charge")["warfareBuff1Multiplier"],
    }
    catalog["mindlinks"] = {name: {"bonus": attrs(name)["mindlinkBonus"], "requirements": requirements([name])}
                            for name in ("Mining Foreman Mindlink", "ORE Mining Director Mindlink")}
    catalog["drones"] = {}
    for drone in ("Ice Harvesting Drone I", "Ice Harvesting Drone II", "'Augmented' Ice Harvesting Drone"):
        data = attrs(drone)
        prereqs = requirements([drone])
        catalog["drones"][drone] = {"duration": data["duration"], "amount": data["miningAmount"],
                                    "waste": data["miningWasteProbability"],
                                    "wasteMultiplier": data["miningWastedVolumeMultiplier"], "requirements": prereqs,
                                    "operationBonus": attrs("Ice Harvesting Drone Operation")["rofBonus"],
                                    "specializationBonus": attrs("Ice Harvesting Drone Specialization")["rofBonus"]
                                    if "Ice Harvesting Drone Specialization" in prereqs else 0}
    for drone in ("Mining Drone I", "Mining Drone II", "'Augmented' Mining Drone"):
        data = attrs(drone)
        prereqs = requirements([drone])
        catalog["drones"][drone] = {"family": "moon", "duration": data["duration"], "amount": data["miningAmount"],
                                    "waste": data["miningWasteProbability"], "wasteMultiplier": data["miningWastedVolumeMultiplier"],
                                    "requirements": prereqs,
                                    "operationBonus": attrs("Mining Drone Operation")["miningAmountBonus"],
                                    "interfacingBonus": attrs("Drone Interfacing")["miningAmountBonus"],
                                    "specializationBonus": attrs("Mining Drone Specialization")["miningAmountBonus"]
                                    if "Mining Drone Specialization" in prereqs else 0}
    skills = set()
    for group in ("variants", "support", "implants", "mindlinks", "drones"):
        for item in catalog[group].values():
            skills.update(item["requirements"])
    skills.update(("Mining", "Mining Precision", "Mining Exploitation", "Ice Harvesting", "Gas Cloud Harvesting", "Drone Interfacing"))
    skills.update(requirements(skills))
    catalog["skills"] = {}
    for skill in sorted(skills):
        data = attrs(skill)
        dependencies = [[name(int(data[f"requiredSkill{i}"])), int(data[f"requiredSkill{i}Level"])]
                        for i in range(1, 7) if data.get(f"requiredSkill{i}")]
        catalog["skills"][skill] = {"id": name2id[skill], "rank": int(data["skillTimeConstant"]),
                                    "primary": aname(int(data["primaryAttribute"])),
                                    "secondary": aname(int(data["secondaryAttribute"])),
                                    "requirements": dependencies}
    # Volumes for compressed cargo must not reuse uncompressed extraction volume.
    uncompressed_names = {item.removeprefix("Compressed ") for item in name2id if item.startswith("Compressed ")}
    catalog["cargoVolumes"] = {str(type_id): types[str(type_id)]["volume"]
        for item, type_id in name2id.items()
        if (item.startswith("Compressed ") or item in uncompressed_names or item in ("Heavy Water", "Liquid Ozone",
            "Strontium Clathrates", "Helium Isotopes", "Hydrogen Isotopes",
            "Oxygen Isotopes", "Nitrogen Isotopes")) and types[str(type_id)].get("volume", 0) > 0}
    refine_source = (Path(__file__).resolve().parents[2] / "src/refine.js").read_text(encoding="utf-8")
    recipes, _ = json.JSONDecoder().raw_decode(refine_source.split("const REFINE=", 1)[1])
    product_names = {product for recipe in recipes.values() if recipe["cat"] in ("ice", "moon") for product in recipe["out"]}
    catalog["productIds"] = {product: name2id[product] for product in sorted(product_names)}
    for type_id in catalog["productIds"].values():
        catalog["cargoVolumes"][str(type_id)] = types[str(type_id)]["volume"]
    catalog["fittings"] = {}
    for key in (*catalog["variants"], *catalog["support"]):
        node = ElementTree.parse(fit_paths[key]).getroot().find("fitting")
        hull = node.find("shipType").get("value")
        sections = []
        for slot in ("low slot", "med slot", "hi slot", "rig slot", "drone bay", "cargo"):
            lines = []
            for item in node.findall("hardware"):
                if not item.get("slot").startswith(slot):
                    continue
                qty = item.get("qty")
                lines.append(item.get("type") + (" x" + qty if qty and int(qty) > 1 else ""))
            if lines:
                sections.append("\n".join(lines))
        catalog["fittings"][key] = {"id": key, "hullId": name2id[hull], "name": node.get("name"),
                                    "eft": f"[{hull}, {node.get('name')}]\n" + "\n\n".join(sections)}
        quantities = {name2id[hull]: 1}
        for item in node.findall("hardware"):
            type_id = name2id[item.get("type")]
            qty = int(item.get("qty") or 1)
            if qty > 0:
                quantities[type_id] = quantities.get(type_id, 0) + qty
        if key == "ice-tech-ii-r2":
            cpu_implant = name2id["Zainou 'Gypsy' CPU Management EE-601"]
            quantities[cpu_implant] = max(1, quantities.get(cpu_implant, 0))
            catalog["fittings"][key]["mandatoryImplants"] = [{"id": cpu_implant, "name": "Zainou 'Gypsy' CPU Management EE-601"}]
        catalog["fittings"][key]["items"] = [[type_id, qty] for type_id, qty in sorted(quantities.items())]
    for group in ("implants", "mindlinks"):
        for item, details in catalog[group].items():
            details["id"] = name2id[item]
    catalog["implants"]["Moon implant pair (MX-1005 + Michi)"] = {"family": "moon", "ids": [name2id[item] for item in moon_implants],
        "amount": catalog["implants"][moon_implants[0]]["amount"] * catalog["implants"][moon_implants[1]]["amount"], "requirements": requirements(moon_implants)}
    catalog["legacyProgression"] = {}
    for material in ("gas", "ice", "moon"):
        for starter, destination in (("procurer", "skiff"), ("retriever", "mackinaw"), ("covetor", "hulk")):
            start = f"{material}-legacy-{starter}-t1"
            if start not in catalog["variants"]:
                continue
            for target, entry in catalog["variants"].items():
                if target.startswith(material + "-") and entry["hullName"].lower() == destination:
                    catalog["legacyProgression"][target] = start
    print("// Generated by tools/mining/omega_catalog.py from SDE 3724492.\nconst OmegaCatalog = Object.freeze(" +
          json.dumps(catalog, indent=2, ensure_ascii=False) + ");\nif (typeof module !== 'undefined' && module.exports) module.exports = OmegaCatalog;")


if __name__ == "__main__":
    main()
