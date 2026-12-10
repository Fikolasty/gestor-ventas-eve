#!/usr/bin/env python3
"""Arma la página única: python3 build.py 1.0.14  ->  index.html

Modo diagnóstico local (D5): python3 build.py 1.0.14 --omega-local
  -> .qa-previews/omega-local.html (carpeta ignorada por Git), con la candidata Plan Omega.
El build normal (index.html, el que publica GitHub Pages) no contiene código de la candidata.

Junta src/shell.html + src/script.js, mete el dataset de reproceso (src/refine.js),
el diccionario de inglés (src/i18n/en.json), las imágenes en base64 (src/assets)
y genera el tema claro (src/light.py + src/styles/themes/*.css). Sin dependencias externas; integra Comparativa Minera desde sus fuentes.
"""
import hashlib, json, os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src'))
import light as LT
import build_sources as BS


class BuildError(Exception):
    """Explicit build failure; unlike assert, it also stops `python -O build.py`."""


def require(condition, message):
    if not condition:
        raise BuildError(message)

R = os.path.dirname(os.path.abspath(__file__))
S = os.path.join(R, 'src')
rd = lambda *p: open(os.path.join(S, *p), encoding='utf-8').read()

USAGE = 'uso: python3 build.py <versión> [--omega-local]   (ej. 1.0.14)'
if len(sys.argv) < 2 or sys.argv[1].startswith('-'):
    sys.exit(USAGE)
v = sys.argv[1]
# D5: Plan Omega solo con --omega-local. Cualquier otra opción se rechaza para que un
# error tipográfico no produzca, sin avisar, un build distinto del pedido.
if any(arg != '--omega-local' for arg in sys.argv[2:]):
    sys.exit(USAGE)
omega_local = '--omega-local' in sys.argv[2:]

js = BS.javascript_sources(rd, rd('script.js'))
# Typed UI messages are embedded in the earliest formatter module so every
# module (including Settings created before translator.js) can use tx(key).
UI_MESSAGES = json.loads(rd('i18n', 'ui.json'))
require(all(set(entry) == {'es','en'} and all(isinstance(v,str) for v in entry.values())
            for entry in UI_MESSAGES.values()), 'Malformed bilingual UI catalog')
# omega.product.* solo lo usa omega-product-view.js (translationKey); el build normal no
# lo necesita. lunar.omega* es el Plan Omega histórico de Minería y se conserva.
OMEGA_UI_PREFIX = 'omega.product.'
OMEGA_UI_KEYS = [key for key in UI_MESSAGES if key.startswith(OMEGA_UI_PREFIX)]
if not omega_local:
    UI_MESSAGES = {key: entry for key, entry in UI_MESSAGES.items() if not key.startswith(OMEGA_UI_PREFIX)}
js = js.replace('/*__UI_CATALOG__*/{}', json.dumps(UI_MESSAGES, ensure_ascii=False, separators=(',', ':')))

js = js.replace('/*__REFINE__*/', rd('refine.js').strip()).replace('__VER__', v)
# Plan Omega candidate (D5). Only --omega-local assembles it; even there
# omega-product-view.js mounts only on file:/localhost (omegaCandidateHost()).
omega_files = ('omega-catalog.js', 'omega-material-catalog.js', 'omega-dogma.js', 'omega-extraction.js', 'omega-fit-cycles.js',
               'omega-training.js', 'omega-qualification.js', 'omega-economy.js', 'omega-simulation.js',
               'omega-scaling.js', 'omega-records.js', 'omega-library.js', 'omega-persistence.js',
               'omega-comparison.js', 'omega-planner.js')
omega_paths = [('js', 'domain', file) for file in omega_files] + [('js', 'ui', 'omega-navigation.js'),
                                                                  ('js', 'ui', 'omega-product-view.js')]
omega_texts = [rd(*path) for path in omega_paths]

# Code of src/mining.js that only serves the candidate: its state and market resolver, the
# Omega Jita cache writes in fetchPrice, the refresh call and the mounts. Each block runs from
# its start anchor through its end anchor (None = the start anchor alone). All checks run on
# the ORIGINAL file, in both modes, before anything is cut:
# - every anchor appears exactly once, the end follows the start, and blocks never overlap
#   or contain another block's anchor;
# - the SHA-256 pins the exact cut text plus the full line before and after it, so code
#   added, moved or deleted inside a block or right next to it stops the build (review the
#   change, then update the hash here);
# - the remainder must not use any candidate identifier (derived below from the sources).
# --omega-local keeps mining.js byte for byte.
OMEGA_MINING_BLOCKS = (
    ('  let omegaCandidateRefresh=null;\n', 'station,key:selection.key};\n  }',
     '4e259d80f8ef827f51356ac279c742924abcd1e209126495a5b8a03ac520d7d2'),
    ('    // D5: the Omega cache is only written where the candidate may mount', '    const cached=PRICE[id];\n',
     'c87502a98d2df7e700873c5f2f8f240c559dd05de14fd618077388f4c40325db'),
    ("      // Only a new network read (a new PRICE object) can clear or set Omega's stale flag",
     '        else omegaJitaStale.add(id);\n      }\n',
     '9828009c0ff9891c43a02c7aec377ed9496c5e7947b757af7be56214388a5c20'),
    ('if(omegaHost)omegaJitaStale.add(id);', None,
     '8da6da34dd39405c34c71ea1af552dfc677834556c2a6917c01de0f245fc5bb4'),
    ('omegaCandidateRefresh?.();', None,
     '898b5aca27cdd1b73d2f26f04f3a926b81a1f19c7baf2a9c02a4cd029ff8bdf1'),
    ("    if(typeof OmegaLocalView!=='undefined')OmegaLocalView.mount(omegaPage,omega);\n",
     '        },true):complete();\n      },\n    });\n',
     'fca98ae990f9b800e6ebe34d3ea569f6d79e94c7ed3c79c6f1c04f97517d864e'),
)
JS_NOISE = re.compile(r"//[^\n]*|/\*[\s\S]*?\*/|'(?:\\.|[^'\\\n])*'|\"(?:\\.|[^\"\\\n])*\"|`(?:\\.|[^`\\])*`")
JS_IDENTIFIER = re.compile(r'[A-Za-z_$][\w$]*')
JS_TOP_LEVEL = re.compile(r'^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)', re.M)
JS_DECLARED = re.compile(r'\b(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)'
                         r'|,\s*([A-Za-z_$][\w$]*)\s*=(?!=)')
JS_WINDOW_SET = re.compile(r'\bwindow\.([A-Za-z_$][\w$]*)\s*=(?!=)')

def code_identifiers(text):
    """Identifiers of JS code, ignoring comments and string/template literals."""
    return set(JS_IDENTIFIER.findall(JS_NOISE.sub(' ', text)))

def omega_mining_spans(source):
    spans = []
    for start, end, window_sha in OMEGA_MINING_BLOCKS:
        end = end or start
        for anchor in {start, end}:
            require(source.count(anchor) == 1, 'Omega block anchor must appear exactly once in mining.js '
                    f'(found {source.count(anchor)}): {anchor!r}')
        i, k = source.index(start), source.index(end)
        require(k >= i, 'Omega block end anchor precedes its start in mining.js: ' + repr(start))
        j = k + len(end)
        line = source.rfind('\n', 0, i) + 1
        before = source.rfind('\n', 0, line - 1) + 1 if line else 0
        last = source.find('\n', j - 1)
        after = source.find('\n', last + 1) if last >= 0 else -1
        require(after >= 0, 'Omega block of mining.js needs a full line after it: ' + repr(start))
        window = source[before:after + 1]
        require(hashlib.sha256(window.encode('utf-8')).hexdigest() == window_sha,
                'Omega block of mining.js or its neighbouring lines changed; review the edit and update '
                'OMEGA_MINING_BLOCKS: ' + repr(start))
        spans.append((i, j))
    spans.sort()
    require(all(a[1] <= b[0] for a, b in zip(spans, spans[1:])), 'Overlapping Omega blocks in mining.js')
    anchors = {anchor for start, end, _ in OMEGA_MINING_BLOCKS for anchor in (start, end or start)}
    for i, j in spans:
        inner = [anchor for anchor in anchors if anchor in source[i:j] and not (
            source.startswith(anchor, i) or source.endswith(anchor, 0, j))]
        require(not inner, 'Omega block of mining.js contains another block anchor: ' + repr(inner))
    return spans

def omega_candidate_names(cut):
    """Candidate identifiers derived from its sources: top-level declarations of the candidate
    modules, plus Omega names declared or referenced as modules in the cut blocks."""
    names = {name for text in omega_texts for name in JS_TOP_LEVEL.findall(text)}
    code = JS_NOISE.sub(' ', cut)
    names |= {name for pair in JS_DECLARED.findall(code) for name in pair if 'omega' in name.lower()}
    names |= {name for name in JS_IDENTIFIER.findall(code) if re.match(r'Omega[A-Z]', name)}
    require(names, 'No Plan Omega candidate identifiers found')
    return names

def candidate_uses(identifiers, names):
    """Identifiers equal to, or extending, a candidate name (e.g. omegaJitaQuotesMirror)."""
    return sorted(identifier for identifier in identifiers if any(identifier.startswith(name) for name in names))

mining_source = rd('mining.js')
mining_spans = omega_mining_spans(mining_source)  # validated in both modes
mining_production = mining_source
for i, j in reversed(mining_spans):
    mining_production = mining_production[:i] + mining_production[j:]
OMEGA_NAMES = omega_candidate_names(''.join(mining_source[i:j] for i, j in mining_spans))
left = candidate_uses(code_identifiers(mining_production), OMEGA_NAMES)
require(not left, 'Omega candidate code outside the known blocks of mining.js: ' + ', '.join(left))
if omega_local:
    omega_sources = '\n'.join(omega_texts[:-2]) + '\n'
    omega_sources += omega_texts[-2] + '\n'
    omega_sources += omega_texts[-1] + '\n'
else:
    mining_source = mining_production
    omega_sources = ''
# Minería · tiempo de hielo y sistema: catálogos SDE estáticos minificados (sin red).
SDE_DIR = ('data', 'sde')
ice_yields = json.loads(rd(*SDE_DIR, 'ice_yields.json'))
sde_types = json.loads(rd(*SDE_DIR, 'types.json'))['types']
sde_systems = json.loads(rd(*SDE_DIR, 'systems.json'))
require(ice_yields['sde'] == sde_systems['sde'] == json.loads(rd(*SDE_DIR, 'types.json'))['sde'],
        'SDE JSON files come from different builds')
ice_ids = {ice['typeId'] for ice in ice_yields['ices']} | {m['typeId'] for ice in ice_yields['ices'] for m in ice['materials']}
require(all(str(i) in sde_types for i in ice_ids), 'Ice typeId without a name in types.json')
compact = lambda value: json.dumps(value, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
SDE_ICE = compact({'ices': ice_yields['ices'],
                   'names': {str(i): {'es': sde_types[str(i)]['es'], 'en': sde_types[str(i)]['en']} for i in sorted(ice_ids)}})
# IDs as differences from the previous row (most are +1); expandSystemCatalog() restores them on load.
system_ids = [row[0] for row in sde_systems['systems']]
require(system_ids == sorted(set(system_ids)), 'systems.json must have unique, ascending solarSystemIDs')
SDE_SYSTEMS = compact({'r': sde_systems['regions'],
                       'd': [[row[0] - prev, *row[1:]] for row, prev in zip(sde_systems['systems'], [0] + system_ids)]})
SDE_SYSTEMS_BUDGET = 170_000
require(len(SDE_SYSTEMS.encode('utf-8')) <= SDE_SYSTEMS_BUDGET,
        f'SDE_SYSTEMS exceeds its {SDE_SYSTEMS_BUDGET} byte budget: {len(SDE_SYSTEMS.encode("utf-8"))}')
require(js.count('/*__SDE_MINING__*/') == 1, 'Expected exactly one /*__SDE_MINING__*/ marker')
js = js.replace('/*__SDE_MINING__*/', 'const SDE_ICE=' + SDE_ICE + ';const SDE_SYSTEMS=' + SDE_SYSTEMS + ';')
js = js.replace('/*__MINING__*/', omega_sources + rd('mining_data.js').strip() + '\n' + mining_source.strip())

# Skills Library is embedded in the distributable index.html, without an extra HTTP file.
# The standalone design runs inside a sandboxed srcdoc iframe, so its CSS cannot affect
# the sales or mining pages. Only sanitized skill levels cross the frame boundary.
skills_doc = rd('skills_preview.html')
skills_doc = re.sub(r'<header\b[^>]*>.*?</header>', '', skills_doc, count=1, flags=re.S)
skills_doc = skills_doc.replace('</style>', """
body{background:transparent!important;min-height:0!important}
.wrap{padding:15px 12px 38px!important}
@media(max-width:600px){.wrap{padding:10px 5px 24px!important}}
</style>""", 1)
skills_doc = skills_doc.replace('function planState(p){', """
let pilotConnected=false,pilotName='',liveLevels=Object.create(null),liveSP=Object.create(null),liveBooks=new Set();
const skillLevels=()=>pilotConnected?liveLevels:demoSkills;
function planState(p){""", 1)
# Exact substitutions preserve the prototype's simulation but activate real levels
# when the main EVE SSO (with existing read_skills permission) supplies them.
skills_doc = skills_doc.replace('demoSkills[', 'skillLevels()[')
skills_doc = skills_doc.replace('demo?all.filter', '(demo||pilotConnected)?all.filter')
skills_doc = skills_doc.replace('const oldLevel=demo?', 'const oldLevel=(demo||pilotConnected)?')
skills_doc = skills_doc.replace('const seen=demo?', 'const seen=(demo||pilotConnected)?')
skills_doc = skills_doc.replace('const trained=demo&&', 'const trained=(demo||pilotConnected)&&')
skills_doc = skills_doc.replace('const owned=demo&&', 'const owned=(demo||pilotConnected)&&')
skills_doc = skills_doc.replace('planQuote(demo?skills.filter', 'planQuote((demo||pilotConnected)?skills.filter')
skills_doc = skills_doc.replace('if(demo){', 'if(demo||pilotConnected){')
skills_doc = skills_doc.replace('if(demo&&seen>=sk.level)', 'if((demo||pilotConnected)&&seen>=sk.level)')
# A skillbook is already owned even if the pilot injected the skill but has trained
# no level yet; do not bill it twice. Account for partial SP on trained skills.
skills_doc = skills_doc.replace("const owned=(demo||pilotConnected)&&(skillLevels()[sk.name]||0)>0;", "const owned=pilotConnected?liveBooks.has(sk.name):demo&&(skillLevels()[sk.name]||0)>0;")
skills_doc = skills_doc.replace("planQuote((demo||pilotConnected)?skills.filter(x=>!(skillLevels()[x.name]>0)):skills)", "planQuote(pilotConnected?skills.filter(x=>!liveBooks.has(x.name)):demo?skills.filter(x=>!(skillLevels()[x.name]>0)):skills)")
skills_doc = skills_doc.replace("return Math.max(0,(spThresholds[skill.level]-spThresholds[oldLevel])*r);", "return pilotConnected?Math.max(0,spThresholds[skill.level]*r-(liveSP[skill.name]||0)):Math.max(0,(spThresholds[skill.level]-spThresholds[oldLevel])*r);")

require('function planState(p)' in skills_doc and 'const skillLevels=' in skills_doc, 'Skills preview substitution failed')
require('liveBooks.has(sk.name)' in skills_doc, 'Skills preview substitution failed')

# Append the safe parent/child bridge before the last script closing tag.
skills_bridge = r"""
let lastReportedHeight=0;
const announceHeight=()=>{const height=Math.max(0,document.documentElement.scrollHeight,document.body.scrollHeight);if(height!==lastReportedHeight){lastReportedHeight=height;parent.postMessage({kind:'mm-skills-height',height},'*');}};
const heightObserver=new ResizeObserver(()=>requestAnimationFrame(announceHeight));
heightObserver.observe(document.body);
window.addEventListener('message',event=>{
  if(event.source!==parent||!event.data||typeof event.data!=='object')return;
  const m=event.data;
  if(m.kind==='mm-skills-language'&&(m.lang==='es'||m.lang==='en')){
    lang=m.lang;render();announceHeight();
  }
  if(m.kind==='mm-skills-theme'&&(m.theme==='dark'||m.theme==='light')){
    document.documentElement.classList.toggle('mm-light',m.theme==='light');
    const tokens=m.tokens&&typeof m.tokens==='object'?m.tokens:{};
    // Accept only fixed visual tokens, never HTML, script, URLs or user-provided CSS.
    for(const key of ['txt','mut','dim','line','line2','clay','ion','gain','loss','surface-card','surface-panel','r-sm','r-md','r-lg']){
      const value=tokens[key];
      if(typeof value==='string'&&value.length<160&&!/[;{}<>]/.test(value))
        document.documentElement.style.setProperty('--mm-'+key,value);
    }
    if(typeof tokens.font==='string'&&tokens.font.length<300&&!/[;{}<>]/.test(tokens.font))
      document.documentElement.style.setProperty('--mm-font',tokens.font);
    if(typeof tokens.size==='string'&&/^\d+(?:\.\d+)?px$/.test(tokens.size))
      document.documentElement.style.setProperty('--mm-size',tokens.size);
    // Theme tokens are pure CSS: no plan recomputation or DOM replacement.
    requestAnimationFrame(announceHeight);
  }
  if(m.kind==='mm-skills-pilot'){
    pilotConnected=!!m.connected&&Array.isArray(m.skills);
    pilotName=String(m.name||'').slice(0,100);
    liveLevels=Object.create(null);liveSP=Object.create(null);liveBooks=new Set();
    if(pilotConnected){
      for(const item of m.skills.slice(0,2500)){
        const id=Number(item.skill_id),level=Number(item.active_skill_level);
        if(!Number.isSafeInteger(id)||!Number.isFinite(level))continue;
        const name=allNames.find(n=>catalog.get(n)?.id===id);
        if(name){liveLevels[name]=Math.max(0,Math.min(5,level));liveSP[name]=Number(item.skillpoints_in_skill)||0;liveBooks.add(name);}
      }
      demo=false;
    }
    // The Skills render owns the connected-state copy and switch presentation.
    // No duplicate DOM overrides: connected pilots auto-enable personalized plans.
    render();
    announceHeight();
  }
  if(m.kind==='mm-skills-measure')announceHeight();
});
parent.postMessage({kind:'mm-skills-ready'},'*');
requestAnimationFrame(announceHeight);
"""
skills_doc = skills_doc.replace('</script>', skills_bridge + '\n</script>', 1)
# Important: the preview HTML contains </script>; escape '<' inside the JS literal.
skills_literal = json.dumps(skills_doc, ensure_ascii=False).replace('<', '\\u003c')
js = js.replace('/*__SKILLS__*/', 'const SKILLS_DOCUMENT=' + skills_literal + ';\n' + rd('skills.js').strip())

D = json.loads(rd('i18n', 'en.json'))
js = js.replace('/*__I18N__*/{}', json.dumps(D, ensure_ascii=False, separators=(',', ':')))

f = rd('shell.html').replace('/*__STYLE_SOURCES__*/', BS.css_sources(rd)).replace('__VER__', v).replace('/*__MINING_CSS__*/', '')
css = f[f.index('<style>') + 7:f.index('</style>')]
f = f.replace('</style>', '/* ===== tema claro (generado desde el oscuro por light.py) ===== */\n'
              + LT.light(css) + '\n' + rd('mining.css') + '\n' + BS.light_sources(rd) + '</style>', 1)
out = (f.replace('__ATHANOR__', rd('assets', 'background.b64').strip())
        .replace('__SIGMA__', rd('assets', 'sigma.b64').strip())
        .replace('__VG__', rd('assets', 'vanguardia.b64').strip())
        .replace('__HULK_ICON__', rd('assets', 'hulk_icon.b64').strip())
        .replace('/*__SCRIPT__*/', js))
if not omega_local:
    # Final D5 gate on the whole normal script: no candidate module, global hook or catalog key.
    script = code_identifiers(js)
    leaked = candidate_uses(script, {name for text in omega_texts for name in JS_TOP_LEVEL.findall(text)})
    require(not leaked, 'Omega candidate identifiers in the normal build: ' + ', '.join(leaked))
    hooks = sorted({name for text in omega_texts for name in JS_WINDOW_SET.findall(text)} & set(JS_WINDOW_SET.findall(js)))
    require(not hooks, 'Omega candidate global hook assigned in the normal build: ' + ', '.join(hooks))
    keys = [key for key in OMEGA_UI_KEYS if json.dumps(key) in js]
    require(not keys, 'Omega candidate catalog keys in the normal build: ' + ', '.join(keys[:5]))
# GitHub Pages sirve index.html; el build --omega-local nunca lo sobrescribe.
p = os.path.join(R, '.qa-previews', 'omega-local.html') if omega_local else os.path.join(R, 'index.html')
if omega_local:
    os.makedirs(os.path.dirname(p), exist_ok=True)
open(p, 'w', encoding='utf-8').write(out)
print('OK', p, f'{len(out)/1e6:.2f} MB')
