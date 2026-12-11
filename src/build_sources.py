"""Ordered source assembly for the single-file GitHub Pages distributable.

This is intentionally a concatenation, NOT JavaScript ES modules. Market Moves+
still uses one global script and CSP allows only inline JS, so concatenating
the exact original source in the same positions preserves lexical scope/order.
Only after regression tests exist should we migrate to actual ES modules.
"""
CSS_PARTS = (
    "00-foundation.css",
    "10-components.css",
    "20-panels.css",
    "30-legacy-layout.css",
    "40-sales-ui.css",
    "50-navigation.css",
    "60-final-layout.css",
    "70-typography.css",
    "80-product-ux.css",
    "90-settings-taxes.css",
    "91-settings-skills.css",
    "92-settings-general-header.css",
    "93-jita.css",
    "94-title-referral.css",
    "95-production.css",
    "96-mining-guide.css",
)
# Light theme order mirrors the former light_extra.css; the final shared table
# geometry follows generated Light rules so both themes use identical layout.
LIGHT_PARTS = (
    "light-foundation.css",
    "light-components.css",
    "light-header-shipping.css",
    "zz-ledger-table.css",
    "zzz-jita.css",
    "zzzz-title-referral.css",
)

def light_sources(read):
    return "".join(read("styles", "themes", file) for file in LIGHT_PARTS)

JS_PARTS = (
    ("/*__MODULE_FORMAT__*/", ("js", "ui", "format.js")),
    ("/*__MODULE_MARKET_PRICING__*/", ("js", "domain", "market-pricing.js")),
    ("/*__MODULE_PRODUCTION_DATA__*/", ("js", "domain", "production-data.js")),
    ("/*__MODULE_PRODUCTION_MATERIALS__*/", ("js", "domain", "production-materials.js")),
    ("/*__MODULE_PRODUCTION_DOMAIN__*/", ("js", "domain", "production.js")),
    ("/*__MODULE_PRODUCTION_RESULT__*/", ("js", "domain", "production-result.js")),
    ("/*__MODULE_PRODUCTION_CHECKLIST__*/", ("js", "domain", "production-checklist.js")),
    ("/*__MODULE_COURIER__*/", ("js", "domain", "courier.js")),
    ("/*__MODULE_INVENTORY_PARSER__*/", ("js", "inventory", "parser.js")),
    ("/*__MODULE_ESI__*/", ("js", "services", "esi.js")),
    ("/*__MODULE_ACCOUNTS__*/", ("js", "services", "accounts.js")),
    ("/*__MODULE_INDUSTRY__*/", ("js", "services", "industry.js")),
    ("/*__MODULE_PRODUCTION_SERVICE__*/", ("js", "services", "production.js")),
    ("/*__MODULE_REFINING__*/", ("js", "domain", "refining.js")),
    ("/*__MODULE_MATERIAL_ECONOMICS__*/", ("js", "domain", "material-economics.js")),
    ("/*__MODULE_PLANNING__*/", ("js", "domain", "planning.js")),
    ("/*__MODULE_LEDGER_UI__*/", ("js", "ui", "ledger.js")),
    ("/*__MODULE_SELLING_RESULTS__*/", ("js", "ui", "selling-results.js")),
    ("/*__MODULE_FULFILLMENT_UI__*/", ("js", "ui", "fulfillment.js")),
    ("/*__MODULE_REFINING_VIEW__*/", ("js", "ui", "refining-view.js")),
    ("/*__MODULE_PLAN_PICKER__*/", ("js", "ui", "plan-picker.js")),
    ("/*__MODULE_JITA__*/", ("js", "ui", "jita.js")),
    ("/*__MODULE_REFRESH__*/", ("js", "app", "refresh.js")),
    ("/*__MODULE_ICE_MINING__*/", ("js", "domain", "ice-mining.js")),
    ("/*__MODULE_MINING_BRIDGE__*/", ("js", "ui", "mining-bridge.js")),
    ("/*__MODULE_SETTINGS_UI__*/", ("js", "ui", "settings.js")),
    ("/*__MODULE_SKILLS_BRIDGE__*/", ("js", "ui", "skills-bridge.js")),
    ("/*__MODULE_TRANSLATOR__*/", ("js", "i18n", "translator.js")),
    ("/*__MODULE_SETTINGS_PERSISTENCE__*/", ("js", "app", "settings-persistence.js")),
    ("/*__MODULE_EVE_SSO__*/", ("js", "auth", "eve-sso.js")),
    ("/*__MODULE_PRODUCTION_JOBS__*/", ("js", "ui", "production-jobs.js")),
    ("/*__MODULE_PRODUCTION_UI__*/", ("js", "ui", "production.js")),
)

def css_sources(read):
    return "".join(read("styles", file) for file in CSS_PARTS)

def javascript_sources(read, script):
    for marker, path in JS_PARTS:
        if script.count(marker) != 1:
            raise ValueError(f"Expected exactly one JS module marker: {marker}")
        script = script.replace(marker, read(*path))
    return script
