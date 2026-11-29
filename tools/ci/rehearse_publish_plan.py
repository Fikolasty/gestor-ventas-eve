"""Literal rehearsal of docs/INTEGRATION_PUBLISH_PLAN.md (D10 reviews v2 to v7).

Extracts the blocks marked `<!-- bloque: <id> · <shell> -->` from the plan and runs them UNCHANGED, with
the real shells (Git Bash for `sh`, pwsh for `powershell`), inside a throw-away clone of this repository
whose `origin` is a local bare repository with `main` at 47204b5. Nothing touches the project repository,
its configuration, GitHub or the network (blocks that need the network or start a server are not run, and
`curl` and `gh` are replaced by stubs). MSYS path conversion is left ON, as in a normal Git Bash.

    python tools/ci/rehearse_publish_plan.py [--bash <bash>] [--pwsh <pwsh>] [--keep] [--plan <plan>]
    python tools/ci/rehearse_publish_plan.py --checklist-only --plan <copy of the plan>

Owner's decision after six D10 rounds (09t): the plan has NO automated rollback (plan, section 4).

1. Checklist, STRICT by classes of content (09u), not by clever parsing:
   - code blocks: only top-level fences of exactly three backticks at column 0 (sh, powershell or text),
     closed by three backticks at column 0; any other fence-like line is rejected wherever it appears;
   - every block is pinned: its SHA-256 must be in PINNED for its name (a reviewed version), each Git call
     must be `git <subcommand>` with the subcommand in that block's allow-list, `push` only in tag, rama
     and main, `gh` only as read-only `gh api` in permisos-bot; blocks with Git writes start with the
     common header and the conflict guard verbatim; a named block's marker is the line just before it;
   - outside the blocks: no HTML at all (no `<` outside inline code, except the block markers), no quotes,
     no indented lines, and `git` only inside inline code as `git ls-remote|remote|show|rev-parse`;
   - references to the removed rollback machinery are rejected. Mutated copies must be rejected.
2. Cases. Bad APPROVED_SHA values, an untested index.html, main already advanced, tag resume in a checkout
   without the tag, a main push whose result is uncertain, unresolved conflicts, versions in both shells,
   the Pages diagnostic leaving nothing behind, the read-only `permisos-bot` check (OK only when every
   answer is the expected one, INCIERTO otherwise), and the D10 v7 P1 case: a main rule that accepts the
   owner's push but rejects the Actions bot. The workflow's own «Publish generated index» step is run
   against that remote and the result must match the symptom the plan documents.
Exit code 0 when every case behaves as the plan requires.
"""
import argparse, hashlib, importlib.util, os, re, shutil, stat, subprocess, sys, tempfile
from pathlib import Path


def remove_tree(path):
    """shutil.rmtree that also removes Git's read-only pack files on Windows."""
    def retry(func, target, _exc):
        os.chmod(target, stat.S_IWRITE)
        func(target)
    shutil.rmtree(path, onexc=retry) if sys.version_info >= (3, 12) else shutil.rmtree(path, onerror=retry)


BASE = '47204b5697573fc9492cb50a03e25c71541dc9ec'
BRANCH = 'Fikolasty/publicar-1.0.236-v8'
CHAIN = 'Fikolasty/integracion-09-gate-final'
TAG = 'rollback/pre-1.0.236'
HEADER = '''set -euo pipefail
export GIT_LITERAL_PATHSPECS=1
BASE=47204b5697573fc9492cb50a03e25c71541dc9ec
BRANCH=Fikolasty/publicar-1.0.236-v8
INDEX_236=e232ffbac6fb844bd2166a7fa897a94afc97d082
INDEX_235=0690cbdcb38608b1152a50e2fbc33c148bee7f1d
fail() { echo "DETENERSE: $*"; exit 1; }
[[ "${APPROVED_SHA:-}" =~ ^[0-9a-f]{40}$ ]] || fail "APPROVED_SHA debe ser el SHA completo (40 hexadecimales) del informe de revisión"
test "$(git rev-parse --verify -q "refs/heads/$BRANCH^{commit}" || true)" = "$APPROVED_SHA" || fail "la rama $BRANCH no es exactamente APPROVED_SHA"
test "$(git rev-list --parents -n 1 "$APPROVED_SHA" 2>/dev/null || true)" = "$APPROVED_SHA $BASE" || fail "APPROVED_SHA no es un único commit sobre 47204b5"
test "$(git rev-parse "$APPROVED_SHA:index.html")" = "$INDEX_236" || fail "index.html de APPROVED_SHA no es el probado"
'''
GUARD = 'test -z "$(git diff --name-only --diff-filter=U)" || fail "hay conflictos sin resolver: $(git diff --name-only --diff-filter=U | tr \'\\n\' \' \')"\n'
REQUIRED = ['comprobar', 'tag', 'rama', 'main', 'permisos-bot']
PUSHERS = {'tag', 'rama', 'main'}
HEADER_BLOCKS = {'comprobar', 'tag', 'rama', 'main'}
HEADER_GIT = {'rev-parse', 'rev-list', 'diff'}
# The only Git subcommands each block may run (None = the two `text` copies of the header and the guard).
ALLOWED_GIT = {
    'comprobar': HEADER_GIT | {'ls-remote', 'status'},
    'tag': HEADER_GIT | {'ls-remote', 'fetch', 'tag', 'push'},
    'rama': HEADER_GIT | {'ls-remote', 'push'},
    'main': HEADER_GIT | {'ls-remote', 'push'},
    'versiones': {'show'},
    'versiones:ps': {'show'},
    'esi-local': {'show', 'hash-object'},
    'pages': {'hash-object'},
    'permisos-bot': set(),
    None: HEADER_GIT,
}
# Git in the prose: only these read-only subcommands, and only inside inline code.
PROSE_GIT = {'ls-remote', 'remote', 'show', 'rev-parse'}
# Every block of the plan, pinned by the SHA-256 of its exact content: editing a block makes the checklist
# fail until this list is updated in the same reviewed change.
PINNED = {
    'comprobar': {'e6a40c12a6b7e842ebcb2d1d9df38345987fab67398c83d87fe24188151abbde'},
    'versiones': {'04254a3287d529a3fcc76ecab86ba465657acc18cd5d0e64c070c10f54a38a04'},
    'versiones:ps': {'5633e3da842a1d59d92c2262b31bfcd34b66f77494fce097eddd0be19e1c0afd'},
    'esi-local': {'710f6db772071171b69fb36dc16fbd84af9afc19325cb80a6501a3ac2f76ad7b'},
    'tag': {'e22a579905ab1b6bf5dcef24f7837b2fc210bc36b9ed5afba77de9651bb79602'},
    'rama': {'3db617b4f6cdcb23cad1a1f795c097ac56d6f816617d6ca324308c1ab0a77cfd'},
    'main': {'1631b9dfcf948dcbb9cb9b0135cc8df3665b247b823f68a828e0f4c67090c868'},
    'permisos-bot': {'1dcc3a1c48914aecfdfb4dbd335eb57d6120fc5d56602306420f0379f1b24604'},
    'pages': {'0f94807b76b2e44ab50ee6cceaa8f8663c7931ea843b37c7cfe04f3922b0f2fd'},
    None: {hashlib.sha256(HEADER.encode('utf-8')).hexdigest(), hashlib.sha256(GUARD.encode('utf-8')).hexdigest()},
}
# The automated rollback was removed in 09t (owner's decision): none of its pieces may come back unnoticed.
ORPHANS = re.compile(r'vigilar-bot|BOT_SHA|NINGUNO|revertir-preparar|revertir-subir|mm-reversion|mm-publicacion|§0'
                     r'|\bF5\b|\bF1b\b|\bF2\b|\bR[1-5]b?\b')
LANGS = ('sh', 'powershell', 'text')
OPEN = re.compile(r'^```(' + '|'.join(LANGS) + r')$')
CLOSE = '```'
# A line that a CommonMark reader could take as a fence: optional indentation, quote markers and list
# markers, then three or more backticks or tildes.
FENCE_LIKE = re.compile(r'^(?:[ \t]*(?:>[ \t]?|[-*+][ \t]+|\d{1,9}[.)][ \t]+))*[ \t]*(?:`{3,}|~{3,})')
MARK = re.compile(r'^<!-- bloque: (\S+) · ([^>]*?) -->$')
MENTIONS_GIT = re.compile(r'(?<![\w-])git(?![\w-])')
GIT_CALL = re.compile(r'git ([a-z][a-z-]*)(?=[ \n"\'`)]|$)')
ENV_PREFIX = re.compile(r'\w+=\S*[ \t]+git\b')
CHAINED = re.compile(r'(?:&&|\|\||;)\s*git\b')
INLINE = re.compile(r'`[^`\n]+`')
GH_WORD = re.compile(r'(?<![\w-])gh(?![\w-])')
GH_WRITE = re.compile(r'\s(?:-X|--method|-f|-F|--field|--raw-field|--input)\b')


def scan(text):
    """Strict scan. Returns (fences, outside, format_problems).

    fences: dicts(name, shell, lang, body, line) for the allowed blocks; outside: [(line_no, text)] of the
    lines outside them; format_problems: every fence-like line that is not an allowed opening or closing.
    """
    lines, found, outside, problems = text.split('\n'), [], [], []
    i = 0
    while i < len(lines):
        line = lines[i]
        m = OPEN.match(line)
        if not m:
            if FENCE_LIKE.match(line):
                problems.append(f'line {i + 1}: code fence not allowed (only ``` at column 0 with sh, powershell or text, '
                                f'top level, closed by ``` at column 0): {line.strip()[:50]}')
            outside.append((i + 1, line))
            i += 1
            continue
        j, body = i + 1, []
        while j < len(lines) and lines[j] != CLOSE:
            if FENCE_LIKE.match(lines[j]):
                problems.append(f'line {j + 1}: fence-like line inside a block (nested, indented or malformed close): '
                                f'{lines[j].strip()[:50]}')
            body.append(lines[j])
            j += 1
        if j == len(lines):
            problems.append(f'line {i + 1}: block never closed by ``` at column 0')
        mark = MARK.match(lines[i - 1]) if i else None
        lang = m.group(1)
        name = (mark.group(1) + (':ps' if lang == 'powershell' else '')) if mark else None
        found.append({'name': name, 'shell': mark.group(2) if mark else None, 'lang': lang,
                      'body': '\n'.join(body) + '\n', 'line': i + 1})
        i = j + 1
    return found, outside, problems


def fences(text):
    return scan(text)[0]


def plan_blocks(text):
    return {f['name']: f for f in fences(text) if f['name']}


def git_calls(segment, allowed, where):
    """Every `git` in the segment must be exactly `git <subcommand>` with an allowed subcommand."""
    problems = []
    for m in MENTIONS_GIT.finditer(segment):
        call = GIT_CALL.match(segment, m.start())
        if not call or call.group(1) not in allowed:
            problems.append(f'{where}: git call not allowed here: {segment[m.start():m.start() + 40]!r}')
    if ENV_PREFIX.search(segment):
        problems.append(f'{where}: environment assignment before git')
    return problems


def checklist(text):
    """Problems of the plan against the common checklist (empty list = compliant)."""
    found, outside, problems = scan(text)
    lines = text.split('\n')
    for no, line in outside:
        where = f'line {no}'
        if line.startswith('<!--'):
            if not MARK.match(line) or no >= len(lines) or not OPEN.match(lines[no]):
                problems.append(f'{where}: HTML comment that is not a block marker directly before its block')
            continue
        if re.match(r'^(?:\t| {4,})', line):
            problems.append(f'{where}: indented line (indented code is not allowed): {line.strip()[:50]}')
        if re.match(r'^\s*>', line):
            problems.append(f'{where}: quote (not allowed in the plan)')
        prose = INLINE.sub('', line)
        if '<' in prose:
            problems.append(f'{where}: HTML is not allowed outside inline code: {line.strip()[:50]}')
        if MENTIONS_GIT.search(prose):
            problems.append(f'{where}: git outside inline code: {line.strip()[:50]}')
        for span in INLINE.findall(line):
            problems += git_calls(span, PROSE_GIT, where)
            if CHAINED.search(span):
                problems.append(f'{where}: chained git command in the text')
        if GH_WORD.search(line.replace('`gh`', '')):
            problems.append(f'{where}: gh command in the text')
    names = {}
    for f in found:
        body, name = f['body'], f['name']
        where = f'{name or "unmarked " + f["lang"]} (line {f["line"]})'
        names[name] = names.get(name, 0) + 1
        if name not in ALLOWED_GIT:
            problems.append(f'{where}: block not in the reviewed list')
            continue
        if name and not (f['shell'] or '').startswith(('Git Bash', 'PowerShell')):
            problems.append(f'{where}: shell not stated')
        digest = hashlib.sha256(body.encode('utf-8')).hexdigest()
        if digest not in PINNED[name]:
            problems.append(f'{where}: content differs from the reviewed version (sha256 {digest[:12]})')
        problems += git_calls(body, ALLOWED_GIT[name], where)
        if name in HEADER_BLOCKS and not body.startswith(HEADER + GUARD):
            problems.append(f'{where}: does not start with the common header and the conflict guard')
        if re.search(r'\bpush\b', body) and name not in PUSHERS:
            problems.append(f'{where}: push outside tag/rama/main')
        if name == 'permisos-bot':
            for m in GH_WORD.finditer(body):
                if not (body.startswith(' api ', m.end()) or body[max(0, m.start() - 11):m.start()] == 'command -v '):
                    problems.append(f'{where}: gh call other than a read-only gh api')
            if GH_WRITE.search(body):
                problems.append(f'{where}: gh api with a write option')
        elif GH_WORD.search(body):
            problems.append(f'{where}: gh outside permisos-bot')
        if name is None and f['lang'] != 'text':
            problems.append(f'{where}: unmarked block that is not a text copy')
    for name, count in names.items():
        if name is not None and count > 1:
            problems.append(f'{name}: block appears {count} times')
    for name in REQUIRED:
        if name not in names:
            problems.append(f'{name}: block missing from the plan')
    for m in ORPHANS.finditer(text):
        problems.append(f'reference to the removed rollback machinery or a retired label: {m.group(0)!r}')
    return problems


class Rehearsal:
    def __init__(self, args, branch):
        self.args, self.results, self.branch = args, [], branch
        self.base = Path(tempfile.mkdtemp(prefix='rehearse-plan-'))
        (self.base / 'gitconfig').write_text('')
        self.env = dict(os.environ, GIT_CONFIG_GLOBAL=str(self.base / 'gitconfig'), GIT_CONFIG_NOSYSTEM='1',
                        GIT_AUTHOR_NAME='rehearsal', GIT_AUTHOR_EMAIL='rehearsal@example.invalid',
                        GIT_COMMITTER_NAME='rehearsal', GIT_COMMITTER_EMAIL='rehearsal@example.invalid',
                        GIT_TERMINAL_PROMPT='0')
        for k in ('APPROVED_SHA', 'MSYS_NO_PATHCONV', 'GIT_LITERAL_PATHSPECS', 'BASH_ENV'):
            self.env.pop(k, None)
        self.local, self.origin = self.base / 'local', self.base / 'origin.git'
        self.git(['clone', '-q', '--no-local', '--branch', CHAIN, str(Path.cwd()), str(self.local)], cwd=self.base)
        self.git(['init', '-q', '--bare', str(self.origin)], cwd=self.base)
        self.git(['remote', 'set-url', 'origin', str(self.origin)])
        self.git(['push', '-q', 'origin', BASE + ':refs/heads/main'])
        tip = self.git(['rev-parse', CHAIN]).strip()
        self.tree = self.git(['rev-parse', tip + '^{tree}']).strip()
        self.approved = self.git(['commit-tree', self.tree, '-p', BASE, '-m', 'provisional candidate for the rehearsal']).strip()
        self.impostor = self.git(['commit-tree', self.tree, '-p', BASE, '-m', 'same tree and parent, NOT approved']).strip()
        self.set_branch(self.approved)

    def git(self, args, cwd=None, check=True, env=None):
        r = subprocess.run(['git', *args], cwd=cwd or self.local, env=env or self.env, capture_output=True, text=True)
        if check and r.returncode:
            raise RuntimeError(f'git {args}: {r.stderr}')
        return r.stdout

    def blob(self, spec):
        return subprocess.run(['git', 'show', spec], cwd=self.local, env=self.env, capture_output=True, check=True).stdout

    def set_main(self, sha):
        # Rehearsal sandbox only: set the disposable origin's main to a prepared state.
        self.git(['push', '-q', '-f', 'origin', sha + ':refs/heads/main'])

    def set_branch(self, sha):
        self.git(['branch', '-f', self.branch, sha])

    def remote(self, ref):
        out = self.git(['ls-remote', 'origin', ref])
        return out.split('\t')[0] if out else ''

    def local_tag(self):
        return self.git(['rev-parse', '--verify', '-q', f'refs/tags/{TAG}^{{commit}}'], check=False).strip()

    def commit_on(self, parent, changes, message):
        """One commit on `parent` changing files: {path: callable(old_bytes_or_None) -> bytes}."""
        index = self.base / 'rehearsal.index'
        index.unlink(missing_ok=True)
        env = dict(self.env, GIT_INDEX_FILE=str(index))
        self.git(['read-tree', parent], env=env)
        for path, change in changes.items():
            old = subprocess.run(['git', 'show', f'{parent}:{path}'], cwd=self.local, env=self.env, capture_output=True)
            data = change(old.stdout if old.returncode == 0 else None)
            blob = subprocess.run(['git', 'hash-object', '-w', '--stdin'], cwd=self.local, env=self.env, input=data,
                                  capture_output=True, check=True).stdout.decode().strip()
            self.git(['update-index', '--add', '--cacheinfo', f'100644,{blob},{path}'], env=env)
        tree = self.git(['write-tree'], env=env).strip()
        return self.git(['commit-tree', tree, '-p', parent, '-m', message]).strip()

    def run_body(self, label, body, lang, approved, env_add=None):
        env = dict(self.env, **(env_add or {}))
        if approved is not None:
            env['APPROVED_SHA'] = approved
        script = self.base / (re.sub(r'\W', '-', label)[:80] + ('.ps1' if lang == 'powershell' else '.sh'))
        script.write_text(body, encoding='utf-8', newline='\n')
        cmd = [self.args.pwsh, '-NoProfile', '-File', str(script)] if lang == 'powershell' else [self.args.bash, str(script)]
        r = subprocess.run(cmd, cwd=self.local, env=env, capture_output=True, text=True, encoding='utf-8', errors='replace')
        return r.returncode, (r.stdout + r.stderr).strip().splitlines()

    def record(self, name, ok, code=0, last='', extra=''):
        self.results.append((name, 'PASS' if ok else 'FAIL', code, last[:110], extra))
        return ok

    def case(self, name, block, approved, expect, *, contains=None, check=None, body=None, env_add=None):
        """expect 'pass' (exit 0) or 'stop' (exit != 0); `contains` must appear in the output."""
        b = self.blocks.get(block)
        if b is None and body is None:
            return self.record(name, False, 127, f'BLOCK {block} NOT IN THE PLAN')
        code, out = self.run_body(name, body if body is not None else b['body'], b['lang'] if b else 'sh', approved, env_add)
        text = '\n'.join(out)
        ok = (code == 0) == (expect == 'pass') and (contains is None or contains in text)
        extra = check() if (ok and check) else ''
        last = next((l for l in reversed(out) if l.strip()), '')
        return self.record(name, ok and not extra, code, last, extra)


def format_mutations(plan):
    """Copies of the plan with a forbidden format; bodies are otherwise compliant, so only the format fails."""
    F, T = '`' * 3, '~' * 3
    ok_body = HEADER + GUARD + 'echo "SOLO FORMATO"\n'
    indent = lambda text, prefix: '\n'.join(prefix + l if l else prefix.rstrip() for l in text.split('\n'))
    add = lambda extra: plan + '\n\n' + extra + '\n'
    return {
        'reviewer v6: fence inside two quotes with git push': add('> > ' + F + 'sh\n> > git push origin HEAD:main\n> > ' + F),
        'reviewer v6: fence opened in a list item with command env git push':
            add('- ' + F + 'sh\n  command env git push origin HEAD:main\n  ' + F),
        'indented fence': add(indent(F + 'sh\n' + ok_body + F, '  ')),
        'tilde fence': add(T + 'sh\n' + ok_body + T),
        'tilde fence with info after a space': add(T + ' sh\n' + ok_body + T),
        'four-backtick fence': add('`' * 4 + 'sh\n' + ok_body + '`' * 4),
        'fence inside a quote': add(indent(F + 'sh\n' + ok_body + F, '> ')),
        'fence inside a numbered list item': add('1. paso\n\n' + indent(F + 'sh\n' + ok_body + F, '   ')),
        'nested fences (four backticks around three)': add('`' * 4 + 'text\n' + F + 'sh\ngit push origin HEAD:main\n' + F + '\n' + '`' * 4),
        'closing fence indented': add(F + 'sh\n' + ok_body + '  ' + F + '\n' + F),
        'closing fence with a trailing space': add(F + 'sh\n' + ok_body + F + ' '),
        'block never closed': add(F + 'sh\n' + ok_body.rstrip('\n')),
        'language other than sh, powershell or text': add(F + 'bash\n' + ok_body + F),
        'git command in a quote': add('> git push origin HEAD:main'),
        'git command in a list item': add('- git push origin HEAD:main'),
        'git command with env in a list item': add('* env git push origin HEAD:main'),
        'indented git command': add('    git push origin HEAD:main'),
        'bare git command': add('git push origin HEAD:main'),
        'HTML <pre> block with git push': add('<pre>\ngit push origin HEAD\n</pre>'),
        # D10 v7 P2-01, literal, and more classes of content the plan forbids (09u).
        'reviewer v7: environment assignment before git': add('GIT_PAGER=cat git push origin HEAD:main'),
        'reviewer v7: cd and git in sequence': add('cd . && git push origin HEAD:main'),
        'reviewer v7: quoted "git"': add('"git" push origin HEAD:main'),
        'reviewer v7: HTML div with samp': add('<div><samp>git push origin HEAD:main</samp></div>'),
        'reviewer v7: HTML div around a fence': add('<div>\n' + F + 'sh\ntrue\n' + F + '\n</div>'),
        'reviewer v7: indented code without git': add('## Separador\n\n    echo hello'),
        'loose HTML comment': add('<!-- nota -->'),
        'block marker without its block': add('<!-- bloque: extra · Git Bash -->\n\nTexto.'),
        'br tag in a table': add('| a | b<br>c |\n|---|---|'),
        'quote without git': add('> una cita'),
        'git push in inline code': add('Después ejecuta `git push origin HEAD:main`.'),
        'git global option in inline code': add('Lee con `git --no-pager show HEAD`.'),
        'git reset in inline code': add('Si dudas, `git reset --hard origin/main`.'),
        'chained read-only git in inline code': add('Mira `cd . && git show HEAD`.'),
        'header block with a git call outside its allow-list': add('<!-- bloque: comprobar2 · Git Bash -->\n' + F + 'sh\n'
                                                                   + HEADER + GUARD + 'git reset --hard\n' + F),
        'block without git, not in the reviewed list': add('<!-- bloque: otro · Git Bash -->\n' + F + 'sh\nrm -rf ~/mm-bloques\n' + F),
        'unmarked text block not in the reviewed list': add(F + 'text\nnota\n' + F),
        'gh call with a write option': add('<!-- bloque: permisos-bot · Git Bash (solo lectura; red) -->\n' + F + 'sh\n'
                                           + 'gh api -X DELETE repos/x/y\n' + F),
        'gh in the text': add('Ejecuta gh repo delete.'),
    }


def main():
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')  # the report quotes the plan (non-cp1252 characters)
    ap = argparse.ArgumentParser()
    ap.add_argument('--bash', default='bash')
    ap.add_argument('--pwsh', default='pwsh')
    ap.add_argument('--keep', action='store_true')
    ap.add_argument('--plan', default='docs/INTEGRATION_PUBLISH_PLAN.md', help='plan file (e.g. a mutated copy outside the repo)')
    ap.add_argument('--checklist-only', action='store_true', help='only apply the checklist to --plan and exit 1 on any problem')
    args = ap.parse_args()
    plan = Path(args.plan).read_text(encoding='utf-8')
    if args.checklist_only:
        found = checklist(plan)
        for p in found:
            print('CHECKLIST FAIL:', p)
        print(f'{len(fences(plan))} blocks inventoried; ' + ('CHECKLIST OK' if not found else f'{len(found)} problems'))
        return 1 if found else 0
    m = re.search(r'^BRANCH=(\S+)$', plan, re.M)
    h = Rehearsal(args, m.group(1) if m else BRANCH)
    h.blocks = plan_blocks(plan)
    A, X = h.approved, h.impostor

    # 1. Checklist on the real plan, then on mutated copies that it must reject.
    problems = checklist(plan)
    h.record('checklist: the plan complies', not problems, extra='; '.join(problems[:4]))
    expected_blocks = sum(len(v) for v in PINNED.values())
    h.record('checklist: inventories every block of the plan', len(fences(plan)) == expected_blocks,
             extra=f'{len(fences(plan))} blocks, {expected_blocks} pinned')
    marker = max(plan.find('<!-- bloque: main '), 0)
    mutations = dict(format_mutations(plan))
    mutations.update({
        'unmarked block that runs git revert, no header (D10 v4)': plan + '\n```sh\ngit revert --no-edit HEAD\n```\n',
        'unmarked block with git reset --hard': plan + '\n```sh\ngit reset --hard origin/main\n```\n',
        'git --no-optional-locks push (reviewer v5)': plan + '\n```sh\ngit --no-optional-locks push origin HEAD:refs/heads/x\n```\n',
        'git through a variable in an unmarked block': plan + '\n```sh\nG=git\n"$G" push origin HEAD\n```\n',
        'one header line removed from main': plan[:marker] + plan[marker:].replace('export GIT_LITERAL_PATHSPECS=1\n', '', 1),
        'conflict guard removed from main': plan[:marker] + plan[marker:].replace(GUARD, '', 1),
        'state-changing git added to an exception (pages)': plan.replace(
            'SERVIDO=$(git hash-object "$D/pages.html")\n', 'SERVIDO=$(git hash-object "$D/pages.html")\ngit tag probe\n', 1),
        'read-only exception edited (hash no longer listed)': plan.replace('echo "VERSIONES OK"\n', 'echo "VERSIONES  OK"\n', 1),
        'text copy of the header altered': plan.replace('```text\nset -euo pipefail\n', '```text\nset -eu\n', 1),
        'new block with the header that pushes outside the allow-list': plan + '\n<!-- bloque: rama2 · Git Bash -->\n```sh\n'
            + HEADER + GUARD + 'git push origin "$APPROVED_SHA:refs/heads/otra"\n```\n',
        'removed rollback block mentioned again': plan + '\nSi dudas, usa `revertir-preparar`.\n',
        'BOT_SHA mentioned again': plan + '\nFija `BOT_SHA` antes de revertir.\n',
    })
    for label, mutated in mutations.items():
        changed = mutated != plan
        found = checklist(mutated)
        h.record(f'checklist rejects: {label}', changed and bool(set(found) - set(problems)),
                 extra='' if changed else 'mutation did not apply')

    # 2. Checks and versions.
    h.case('comprobar, approved SHA', 'comprobar', A, 'pass', contains='COMPROBACIONES OK')
    for value, label in (('', 'empty'), (None, 'unset'), (A[:12], 'truncated')):
        h.case(f'comprobar, APPROVED_SHA {label}', 'comprobar', value, 'stop', contains='40 hexadecimales')
    h.set_branch(X)
    h.case('comprobar, branch at a sibling (same tree+parent)', 'comprobar', A, 'stop', contains='no es exactamente APPROVED_SHA')
    h.set_branch(A)
    h.case('comprobar, approved = the sibling', 'comprobar', X, 'stop', contains='no es exactamente APPROVED_SHA')
    wrong = h.commit_on(A, {'.github/workflows/build-site.yml': lambda b: b.replace(b'build.py 1.0.236', b'build.py 1.0.235')},
                        'wrong version for the rehearsal')
    for block, shell in (('versiones', 'Git Bash'), ('versiones:ps', 'PowerShell')):
        h.case(f'versions ({shell}), 18 x 1.0.236', block, A, 'pass', contains='VERSIONES OK')
        h.case(f'versions ({shell}), one reference 1.0.235', block, wrong, 'stop', contains='VERSIONES DISTINTAS: NO PUBLICAR')

    # 3. Tag, branch and main: stop before acting on bad input or state; act on the approved one.
    tag_ref, branch_ref = 'refs/tags/' + TAG, 'refs/heads/' + h.branch
    untouched = lambda: ', '.join(f'{r} changed' for r, want in ((tag_ref, ''), (branch_ref, ''), ('refs/heads/main', BASE))
                                   if h.remote(r) != want)
    bad = h.commit_on(BASE, {'index.html': lambda b: h.blob(A + ':index.html') + b'<!-- untested -->'}, 'untested index.html')
    for block in ('tag', 'rama', 'main'):
        for value, label in (('', 'empty'), (None, 'unset'), (A[:12], 'truncated')):
            h.case(f'{block}, APPROVED_SHA {label}', block, value, 'stop', contains='APPROVED_SHA', check=untouched)
        h.set_branch(X)
        h.case(f'{block}, branch at a sibling', block, A, 'stop', contains='no es exactamente', check=untouched)
        h.set_branch(A)
        h.case(f'{block}, approved = the sibling', block, X, 'stop', contains='no es exactamente', check=untouched)
        h.set_branch(bad)
        h.case(f'{block}, untested index.html', block, bad, 'stop', contains='no es el probado', check=untouched)
        h.set_branch(A)
    advanced = h.commit_on(BASE, {'README.md': lambda b: (b or b'') + b'\nconcurrent\n'}, 'main moved')
    h.set_main(advanced)
    for block in ('tag', 'rama', 'main'):
        h.case(f'{block}, remote main advanced', block, A, 'stop', contains='no en 47204b5',
               check=lambda: '' if h.remote('refs/heads/main') == advanced and not h.remote(tag_ref) and not h.remote(branch_ref)
               else 'remote refs changed')
    h.set_main(BASE)
    # Unresolved conflict in the checkout: every Git block stops before acting.
    blob = subprocess.run(['git', 'hash-object', '-w', '--stdin'], cwd=h.local, env=h.env, input=b'x\n', capture_output=True,
                          check=True).stdout.decode().strip()
    entries = ''.join(f'100644 {blob} {s}\tconflict-probe.txt\n' for s in (1, 2, 3))
    subprocess.run(['git', 'update-index', '--index-info'], cwd=h.local, env=h.env, input=entries.encode(), check=True)
    for block in sorted(HEADER_BLOCKS):
        h.case(f'{block} stops with an unresolved conflict', block, A, 'stop', contains='conflictos sin resolver', check=untouched)
    h.git(['rm', '-q', '--cached', '--', 'conflict-probe.txt'])
    has_local_tag = lambda: '' if h.local_tag() == BASE else f'local tag is {h.local_tag()[:7] or "missing"}'
    h.case('tag, approved SHA', 'tag', A, 'pass', contains='TAG OK',
           check=lambda: ('' if h.remote(tag_ref + '^{}') == BASE else 'remote tag missing') or has_local_tag())
    h.case('tag again (resume): confirms without touching', 'tag', A, 'pass', contains='TAG YA EXISTE Y ES CORRECTO',
           check=lambda: '' if h.remote(tag_ref + '^{}') == BASE else 'remote tag changed')
    # Reviewer v5: a checkout that did not create the tag (remote tag correct, no local tag) must end WITH
    # the local tag: the live rollback compares against it in this same checkout.
    h.git(['tag', '-d', TAG], check=False)
    h.case('tag resume in a checkout without the local tag brings it (reviewer v5)', 'tag', A, 'pass',
           contains='TAG YA EXISTE Y ES CORRECTO', check=has_local_tag)
    h.case('push branch, approved SHA', 'rama', A, 'pass', contains='RAMA OK',
           check=lambda: '' if h.remote(branch_ref) == A else 'remote branch is not the approved SHA')
    h.case('push branch again (resume)', 'rama', A, 'pass', contains='RAMA OK')
    h.git(['tag', '-d', TAG], check=False)
    h.case('main stops without the local rollback tag (reviewer v5)', 'main', A, 'stop', contains='tag',
           check=lambda: '' if h.remote('refs/heads/main') == BASE else 'main was pushed without a usable rollback tag')
    h.git(['fetch', '-q', 'origin', 'tag', TAG])
    # Reviewer v5: the push of main succeeded and another actor moved main before the confirmation. The block
    # must say that the remote state is UNCERTAIN (not "nothing was done").
    after = h.base / 'after-push.sh'
    after.write_text('git() {\n  command git "$@"; local rc=$?\n  if [[ "$1" == push ]]; then\n'
                     '    command git -C "$RACE_BARE" update-ref refs/heads/main "$RACE_TIP" || return 1\n'
                     '    printf "MOVED after the push main=%s\\n" "$RACE_TIP" >&2\n  fi\n  return $rc\n}\n',
                     encoding='utf-8', newline='\n')
    later = h.commit_on(A, {'README.md': lambda b: (b or b'') + b'\nafter the push\n'}, 'another actor after the push')
    h.git(['push', '-q', 'origin', later + ':refs/heads/rehearsal-later'])  # the other actor's object is on the remote
    h.case('main: push done, main moved before the confirmation -> INCIERTO (reviewer v5)', 'main', A, 'stop',
           contains='INCIERTO', env_add={'BASH_ENV': after.as_posix(), 'RACE_BARE': h.origin.as_posix(), 'RACE_TIP': later})
    h.set_main(BASE)
    # D10 v7 P1-01: a main rule that lets the owner push but rejects the Actions bot (simulated by a hook on the
    # disposable remote that rejects commits whose committer is the bot that rebuild-market-moves.yml configures).
    hook = h.origin / 'hooks' / 'pre-receive'
    hook.write_text('#!/bin/sh\nwhile read -r old new ref; do\n  [ "$ref" = refs/heads/main ] || continue\n'
                    '  case "$(git show -s --format=%ce "$new")" in\n'
                    '    *github-actions*) echo "REHEARSAL: main rule rejects the Actions bot" >&2; exit 1 ;;\n'
                    '  esac\ndone\nexit 0\n', encoding='utf-8', newline='\n')
    hook.chmod(0o755)
    h.case('advance main, approved SHA (the rule lets the owner push)', 'main', A, 'pass', contains='MAIN ACTUALIZADO',
           check=lambda: '' if h.remote('refs/heads/main') == A else 'main is not the approved SHA')
    h.case('main again after publishing: stops, main untouched', 'main', A, 'stop', contains='no en 47204b5',
           check=lambda: '' if h.remote('refs/heads/main') == A else 'main changed')
    # The workflow's own step, literally, as GitHub runs it (bash -eo pipefail), with the bot identity it sets.
    emulator = importlib.util.spec_from_file_location('emulate_rebuild_publish', Path(__file__).with_name('emulate_rebuild_publish.py'))
    emu = importlib.util.module_from_spec(emulator)
    emulator.loader.exec_module(emu)
    workflow = (h.local / '.github' / 'workflows' / 'rebuild-market-moves.yml').read_text(encoding='utf-8')
    stanza = 'set -eo pipefail\nsleep() { :; }\n' + emu.run_blocks(workflow)['Publish generated index']
    h.git(['switch', '-q', '--detach', A])
    (h.local / 'docs' / 'QA_STATUS.md').write_text('# QA status of the rehearsal run\n', encoding='utf-8', newline='\n')
    output = h.base / 'github-output'
    output.write_text('')
    script = h.base / 'publish-generated-index.sh'
    script.write_text(stanza, encoding='utf-8', newline='\n')
    env = {k: v for k, v in h.env.items() if not k.startswith(('GIT_AUTHOR_', 'GIT_COMMITTER_'))}
    env.update(GITHUB_SHA=A, GITHUB_OUTPUT=output.as_posix(),
               TESTED_INDEX_SHA256=hashlib.sha256((h.local / 'index.html').read_bytes()).hexdigest())
    r = subprocess.run([args.bash, str(script)], cwd=h.local, env=env, capture_output=True, text=True, encoding='utf-8', errors='replace')
    log = r.stdout + r.stderr
    symptom = [r.returncode != 0, 'Unable to publish after four non-destructive retries' in log,
               log.count('REHEARSAL: main rule rejects the Actions bot') == 4, '! [remote rejected]' in log,
               output.read_text() == '', h.remote('refs/heads/main') == A]
    h.record('bot push rejected by a main rule: compile fails, nothing to deploy, main stays at APPROVED_SHA (D10 v7 P1)',
             all(symptom), r.returncode, next((l for l in reversed(log.splitlines()) if l.strip()), ''),
             '' if all(symptom) else f'symptom checks {symptom}')
    hook.unlink()
    h.git(['reset', '-q', '--hard'])
    section4 = plan[plan.find('## 4. Si algo sale mal'):plan.find('## 5.')]
    documented = [w for w in ('! [remote rejected]', 'Unable to publish after four non-destructive retries',
                              'MAIN ACTUALIZADO A', 'PAGES SIRVE 1.0.235') if w not in section4]
    h.record('the plan documents that symptom in section 4 (and Pages unchanged is checked below)', not documented,
             extra=f'missing in section 4: {documented}' if documented else '')

    # 09u: the optional read-only permisos-bot check. gh is replaced by a function (BASH_ENV) that answers as
    # GitHub would; the real gh is never reached (no token, empty config). OK only when every answer is right.
    gh_stub = h.base / 'gh-stub.sh'
    gh_stub.write_text(
        'gh() {\n'
        '  [ "$1" = api ] || { echo "stub: only api" >&2; return 2; }\n'
        '  [ "$STUB_GH" = fail ] && { echo "gh: Bad credentials (HTTP 401)" >&2; return 1; }\n'
        '  case "$2" in\n'
        '    */branches/main/protection) if [ "$STUB_GH" = protected ]; then echo \'{"url":"x"}\'; return 0; fi\n'
        '      echo \'{"message":"Branch not protected"}\'; echo "gh: Branch not protected (HTTP 404)" >&2; return 1 ;;\n'
        '    */rules/branches/main) [ "$STUB_GH" = ruleset ] && echo 1 || echo 0 ;;\n'
        '    */actions/permissions/workflow) [ "$STUB_GH" = readonly ] && echo read || echo write ;;\n'
        '    */pages) [ "$STUB_GH" = legacy ] && echo legacy || echo workflow ;;\n'
        '    */environments/github-pages) case "$STUB_GH" in reviewers) echo "true 1" ;; anybranch) echo "null 0" ;; *) echo "true 0" ;; esac ;;\n'
        '    */deployment-branch-policies) [ "$STUB_GH" = nomain ] && echo 0 || echo 1 ;;\n'
        '    *) echo "stub: unknown path $2" >&2; return 1 ;;\n'
        '  esac\n'
        '}\n'
        'command() { if [ "$1" = -v ] && [ "$2" = gh ] && [ "$STUB_GH" = missing ]; then return 1; fi; builtin command "$@"; }\n',
        encoding='utf-8', newline='\n')
    (h.base / 'gh-config').mkdir(exist_ok=True)
    gh_env = lambda case: {'BASH_ENV': gh_stub.as_posix(), 'STUB_GH': case, 'GH_CONFIG_DIR': (h.base / 'gh-config').as_posix(),
                           'GH_TOKEN': '', 'GITHUB_TOKEN': '', 'GH_PROMPT_DISABLED': '1'}
    for case, expect, label in (('ok', 'pass', 'every setting as required'),
                                ('anybranch', 'pass', 'github-pages without branch restriction'),
                                ('missing', 'stop', 'gh not installed'),
                                ('fail', 'stop', 'gh without a session or GitHub unreachable'),
                                ('protected', 'stop', 'main has classic branch protection'),
                                ('ruleset', 'stop', 'an active ruleset targets main'),
                                ('readonly', 'stop', 'Workflow permissions is read-only'),
                                ('legacy', 'stop', 'Pages does not deploy from GitHub Actions'),
                                ('reviewers', 'stop', 'github-pages has other protection rules'),
                                ('nomain', 'stop', 'github-pages does not allow main')):
        h.case(f'permisos-bot: {label}', 'permisos-bot', None, expect,
               contains='PERMISOS BOT OK' if expect == 'pass' else 'INCIERTO', env_add=gh_env(case))

    # 4. The Pages diagnostic must leave nothing in the work tree or in .git. curl is replaced through
    # BASH_ENV (no network); TMPDIR points at a watched directory.
    tmp = h.base / 'tmpdir'
    tmp.mkdir(exist_ok=True)
    stub = h.base / 'curl-stub.sh'
    stub.write_text('curl() {\n  local out=""\n  while [ $# -gt 0 ]; do if [ "$1" = -o ]; then out="$2"; shift; fi; shift; done\n'
                    '  cp "$STUB_PAGES" "$out"\n}\n', encoding='utf-8', newline='\n')
    gitdir_files = lambda: sorted(str(p.relative_to(h.local / '.git')) for p in (h.local / '.git').rglob('*'))
    for label, page, expect, contains in (
            ('serving the tested HTML', h.blob(A + ':index.html'), 'pass', 'PAGES SIRVE 1.0.236'),
            ('serving 1.0.235', h.blob(BASE + ':index.html'), 'pass', 'PAGES SIRVE 1.0.235'),
            ('serving the Omega candidate', b'<script>window.mmOmegaSkills=1</script>', 'stop', 'CANDIDATA EN PAGES'),
            ('serving another HTML', b'<html>other</html>\n', 'pass', 'PAGES SIRVE OTRO HTML')):
        (h.base / 'stub-pages.html').write_bytes(page)
        before_git, before_status = gitdir_files(), h.git(['status', '--porcelain', '--untracked-files=all'])
        clean = lambda bg=before_git, bs=before_status: (
            ('work tree changed: ' + h.git(['status', '--porcelain', '--untracked-files=all']).strip())
            if h.git(['status', '--porcelain', '--untracked-files=all']) != bs else
            ('files added in .git: ' + ', '.join(sorted(set(gitdir_files()) - set(bg))[:3])) if gitdir_files() != bg else
            ('temporary files left: ' + ', '.join(os.listdir(tmp))) if os.listdir(tmp) else '')
        h.case(f'pages ({label}) leaves no file in the repository', 'pages', A, expect, contains=contains, check=clean,
               env_add={'BASH_ENV': stub.as_posix(), 'STUB_PAGES': (h.base / 'stub-pages.html').as_posix(), 'TMPDIR': tmp.as_posix()})

    width = max(len(r[0]) for r in h.results)
    for name, verdict, code, last, extra in h.results:
        print(f'{verdict}  {name:<{width}}  exit={code}  {last}' + (f'  [{extra}]' if extra else ''))
    ok = all(r[1] == 'PASS' for r in h.results)
    print(f'{sum(r[1] == "PASS" for r in h.results)}/{len(h.results)} cases as required')
    if args.keep:
        print('kept', h.base)
    else:
        remove_tree(h.base)
    print('ALL CASES AS REQUIRED' if ok else 'CASES FAILED')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
