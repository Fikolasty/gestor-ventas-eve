"""Local emulation of the publication path of .github/workflows/rebuild-market-moves.yml (D10 P1-01).

Runs the real `run:` blocks of the compile job (build, Omega preview, QA status, publish, staging, the
final main check and the failure record) and of the deploy job (public verification) with bash -e
against throw-away Git repositories: a bare `origin` with `main`, a runner clone (actions/checkout) and
a second clone that pushes concurrent commits to main. Steps after a failure are skipped and the
`if: failure()` record runs, as in Actions. Nothing touches the project repository, GitHub or the
network: `curl` serves a local file, `sleep` is a no-op and Git runs with an empty global config
(GIT_CONFIG_GLOBAL, GIT_CONFIG_NOSYSTEM). The stub directory is prepended inside every step script, so
Git Bash launchers that rewrite PATH (D:\\Git\\bin\\bash.exe) still use the stubs.

Usage, from the root of an LF copy (git -c core.autocrlf=false archive) whose index.html is exactly
`python build.py <version>` of that copy, normalized to LF:

    python tools/ci/emulate_rebuild_publish.py [--workflow <file>] [--expect-defects S4,S11,...] [--keep]

Default: the workflow must meet every expectation of every scenario. --expect-defects LIST: the listed
scenarios must FAIL their expectations (the defect is reproduced with an older workflow) and every
other scenario must still meet them. Exit code 0 when that holds.

Invariants checked in every scenario, besides its own expected outcome:
- every bot commit on main ("build: publish ...") changes only index.html and docs/QA_STATUS.md, and
  its index.html is the exact build that passed QA;
- every failure record on main ("ci: record failed ...") changes only docs/CI_FAILURE.md and keeps the
  index.html of its parent;
- when the run publishes: main, _site and the "public" HTML are the tested bytes.
Requires bash, git, sha256sum, cut and tr (Git Bash on Windows or any Linux shell).
"""
import argparse, hashlib, json, os, re, shutil, stat, subprocess, sys, tempfile
from pathlib import Path
def remove_tree(path):
    """shutil.rmtree that also removes Git's read-only pack files on Windows."""
    def retry(func, target, _exc):
        os.chmod(target, stat.S_IWRITE)
        func(target)
    shutil.rmtree(path, onexc=retry) if sys.version_info >= (3, 12) else shutil.rmtree(path, onerror=retry)


ROOT = Path.cwd()
STEPS = {'build': ('build_site', 'Build single-file app'),
         'preview': ('build_omega_preview', 'Build Plan Omega local preview for tests (not published)'),
         'record': (None, 'Record verification evidence'),
         'publish': ('publish_site', 'Publish generated index'),
         'stage': (None, 'Stage verified site for Pages'),
         'confirm': (None, 'Confirm main still holds the tested index.html'),
         'failure': (None, 'Record failed build gate'),
         'verify': (None, 'Verify the public site serves the static SP banner')}
OPTIONAL = {'confirm'}  # absent in workflows older than the D10 v2 corrections
BOT, RECORD = 'build: publish Market Moves+', 'ci: record failed'


def run_blocks(text):
    """Map step name -> dedented `run: |` block (minimal parser for this workflow's layout)."""
    lines, blocks, name = text.splitlines(), {}, None
    for i, line in enumerate(lines):
        m = re.match(r'^\s*- name: (.+)$', line)
        if m:
            name = m.group(1).strip()
            continue
        m = re.match(r'^(\s*)run: \|\s*$', line)
        if m and name:
            indent, body = len(m.group(1)), []
            for nxt in lines[i + 1:]:
                if nxt.strip() and len(nxt) - len(nxt.lstrip()) <= indent:
                    break
                body.append(nxt)
            width = min(len(b) - len(b.lstrip()) for b in body if b.strip())
            blocks[name] = '\n'.join(b[width:] for b in body).rstrip() + '\n'
            name = None
    return blocks


def sha(data):
    return hashlib.sha256(data).hexdigest()


def posix(path):
    p = str(path).replace('\\', '/')
    return '/' + p[0].lower() + p[2:] if re.match(r'^[A-Za-z]:/', p) else p


class Sandbox:
    def __init__(self, base, bash):
        self.base, self.bash = base, bash
        self.shim = base / 'shim'
        self.shim.mkdir()
        # python3 -> the real interpreter; on Windows build.py writes CRLF, CI (Ubuntu) writes LF.
        (self.shim / 'python3').write_text(
            '#!/bin/bash\n"$EMU_REAL_PY" "$@"; rc=$?\n'
            'if [ "${1:-}" = build.py ]; then\n'
            '  for f in index.html .qa-previews/omega-local.html; do [ -f "$f" ] && "$EMU_REAL_PY" -c '
            '"import sys;p=sys.argv[1];b=open(p,\'rb\').read().replace(b\'\\r\\n\',b\'\\n\');open(p,\'wb\').write(b)" "$f"; done\n'
            '  if [ -n "${EMU_INJECT_INDEX:-}" ] && [ "${3:-}" != --omega-local ]; then printf \'%s\' "$EMU_INJECT_INDEX" >> index.html; fi\n'
            'fi\nexit $rc\n', newline='\n')
        (self.shim / 'sleep').write_text('#!/bin/bash\nexit 0\n', newline='\n')
        # curl ... -o FILE URL: copies $EMU_PAGES (the "public" HTML) or fails like an HTTP error.
        (self.shim / 'curl').write_text(
            '#!/bin/bash\nout=""\nwhile [ $# -gt 0 ]; do [ "$1" = -o ] && { out="$2"; shift; }; shift; done\n'
            '[ -f "${EMU_PAGES:-}" ] || exit 22\nif [ -n "$out" ]; then cp "$EMU_PAGES" "$out"; else cat "$EMU_PAGES"; fi\n',
            newline='\n')
        for f in self.shim.iterdir():
            f.chmod(0o755)
        (base / 'gitconfig').write_text('')
        self.env = dict(os.environ, EMU_REAL_PY=sys.executable, MSYS_NO_PATHCONV='1',
                        GIT_CONFIG_GLOBAL=str(base / 'gitconfig'), GIT_CONFIG_NOSYSTEM='1',
                        GIT_AUTHOR_NAME='emulator', GIT_AUTHOR_EMAIL='emulator@example.invalid',
                        GIT_COMMITTER_NAME='emulator', GIT_COMMITTER_EMAIL='emulator@example.invalid',
                        GITHUB_RUN_ID='4242', GIT_TERMINAL_PROMPT='0')
        self.env.pop('EMU_INJECT_INDEX', None)
        seed = base / 'seed'
        self.git(['init', '-q', '-b', 'main', str(seed)])
        self.git(['--git-dir', str(seed / '.git'), '--work-tree', str(ROOT), 'add', '-A'])
        self.git(['--git-dir', str(seed / '.git'), 'commit', '-q', '-m', 'source under test'])
        self.git(['clone', '-q', '--bare', str(seed), str(base / 'template.git')])

    def git(self, args, cwd=None, check=True, binary=False):
        return subprocess.run(['git', *args], cwd=cwd, env=self.env, check=check, capture_output=True,
                              text=not binary)

    def origin(self, d, *args, binary=False):
        return self.git(['--git-dir', str(d / 'origin.git'), *args], binary=binary)

    def push_change(self, d, path, text, message, replace=False, prepend=False):
        other = d / 'other'
        self.git(['pull', '-q', '--ff-only'], cwd=other)
        target = other / path
        target.parent.mkdir(parents=True, exist_ok=True)
        old = target.read_bytes() if target.exists() and not replace else b''
        new = text if isinstance(text, bytes) else text.encode('utf-8')
        target.write_bytes(new + old if prepend else old + new)
        self.git(['add', path], cwd=other)
        self.git(['commit', '-q', '-m', message], cwd=other)
        self.git(['push', '-q', 'origin', 'HEAD:main'], cwd=other)

    def step(self, d, blocks, key, env):
        out = d / ('output-' + key)
        out.write_text('')
        script = d / ('step-' + key + '.sh')
        assert '${{' not in blocks[STEPS[key][1]], key + ': unresolved expression in run block'
        script.write_text('export PATH="' + posix(self.shim) + ':$PATH"\n' + blocks[STEPS[key][1]], encoding='utf-8',
                          newline='\n')
        r = subprocess.run([self.bash, '-e', str(script)], cwd=d / 'runner', env=dict(env, GITHUB_OUTPUT=str(out)),
                           capture_output=True, text=True)
        outputs = dict(line.split('=', 1) for line in out.read_text().splitlines() if '=' in line)
        for line in (d / 'github-env').read_text().splitlines():
            if '=' in line:
                k, v = line.split('=', 1)
                env[k] = v
        (d / ('log-' + key + '.txt')).write_text(r.stdout + r.stderr)
        return r.returncode, outputs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--workflow', default='.github/workflows/rebuild-market-moves.yml')
    ap.add_argument('--expect-defects', default='', help='comma-separated scenario ids that must reproduce a defect')
    ap.add_argument('--bash', default='bash')
    ap.add_argument('--keep', action='store_true')
    ap.add_argument('--only', default='', help='comma-separated scenario ids to run (default: all)')
    args = ap.parse_args()
    only = {s.strip() for s in args.only.split(',') if s.strip()}
    defects = {s.strip() for s in args.expect_defects.split(',') if s.strip()}
    blocks = run_blocks(Path(args.workflow).read_text(encoding='utf-8'))
    missing = [k for k, (_, name) in STEPS.items() if name not in blocks and k not in OPTIONAL]
    assert not missing, 'workflow steps not found: ' + ', '.join(missing)
    base = Path(tempfile.mkdtemp(prefix='emu-rebuild-'))
    sb = Sandbox(base, args.bash)
    results = []

    def run(sid, title, *, setup=None, after_build=None, after_tests=None, before_stage=None, after_stage=None,
            pages=None, inject=None, skip_record=False, expect='publish', extra=None):
        """expect: 'publish' or the step that must stop the run (later compile steps are skipped)."""
        if only and sid not in only:
            return True
        d = base / sid
        d.mkdir()
        sb.git(['clone', '-q', '--bare', str(base / 'template.git'), str(d / 'origin.git')])
        sb.git(['clone', '-q', str(d / 'origin.git'), str(d / 'other')])
        if setup:
            setup(d)
        sb.git(['clone', '-q', str(d / 'origin.git'), str(d / 'runner')])
        (d / 'github-env').write_text('')
        source = sb.git(['rev-parse', 'HEAD'], cwd=d / 'runner').stdout.strip()
        env = dict(sb.env, GITHUB_SHA=source, GITHUB_ENV=str(d / 'github-env'))
        if inject:
            env['EMU_INJECT_INDEX'] = inject
        trace, failed, build_out, publish_out = [], None, {}, {}
        hooks = {'build': after_build, 'preview': after_tests, 'publish': before_stage, 'stage': after_stage}
        for key in ['build', 'preview', 'record', 'publish', 'stage', 'confirm']:
            if (key == 'record' and skip_record) or STEPS[key][1] not in blocks:
                continue
            if key in ('stage', 'confirm') and publish_out.get('published') != 'true':
                continue
            code, out = sb.step(d, blocks, key, env)
            env.pop('EMU_INJECT_INDEX', None)
            build_out = out if key == 'build' else build_out
            publish_out = out if key == 'publish' else publish_out
            trace.append(f'{key}={code}')
            if code:
                failed = key
                break
            if hooks.get(key):
                hooks[key](d)
        before_failure = sha(sb.origin(d, 'show', 'main:index.html', binary=True).stdout)
        if failed:
            env['CHECKS'] = json.dumps({STEPS[failed][0] or failed: {'outcome': 'failure'}})
            code, _ = sb.step(d, blocks, 'failure', env)
            trace.append(f'failure={code}')
        elif publish_out.get('published') == 'true':
            env['PAGES_URL'] = 'https://pages.example.invalid/'
            env['EXPECTED_INDEX_SHA256'] = build_out.get('index_sha256', '')
            env['EMU_PAGES'] = str(pages(d) if pages else d / 'runner' / '_site' / 'index.html')
            code, _ = sb.step(d, blocks, 'verify', env)
            trace.append(f'verify={code}')
            failed = 'verify' if code else None
        tested = build_out.get('index_sha256', '')
        problems = check(sb, d, source, tested, expect, failed, trace, before_failure)
        if extra and not problems:
            problems += extra(d, tested)
        defect = sid in defects
        ok = bool(problems) if defect else not problems
        verdict = ('DEFECT REPRODUCED' if problems else 'DEFECT NOT REPRODUCED') if defect else ('PASS' if ok else 'FAIL')
        results.append((sid, title, verdict, ' '.join(trace), problems))
        if not args.keep:
            remove_tree(d)
        return ok

    def stale_source(d):  # the commit under test carries an older index.html than its build
        sb.push_change(d, 'index.html', '<!-- stale committed build -->', 'source with a stale index.html')

    def foreign_index(d):  # at the top of the file: never conflicts with the bot's change at the end
        sb.push_change(d, 'index.html', '<!-- foreign html -->\n', 'concurrent HTML-only write to main', prepend=True)

    def tamper(text):
        return lambda d: (d / 'runner' / 'index.html').write_bytes((d / 'runner' / 'index.html').read_bytes() + text.encode())

    def foreign_pages(d):
        path = d / 'foreign-pages.html'
        path.write_bytes((d / 'runner' / '_site' / 'index.html').read_bytes() + b'<!-- served but not tested -->')
        return path

    def qa_status_is_ours(d, tested):
        text = sb.origin(d, 'show', 'main:docs/QA_STATUS.md').stdout
        return [] if '4242' in text else ['main QA_STATUS.md is not the one written by this run']

    def to_tested(d):  # main advances to exactly the tested bytes (strict rule: stop and retry)
        built = (d / 'runner' / 'index.html').read_bytes()
        sb.push_change(d, 'index.html', built, 'main already at the tested HTML', replace=True)

    oks = [
        run('S1', 'baseline'),
        run('S2', 'main gets docs while CI runs', after_tests=lambda d: sb.push_change(d, 'README.md', '\nconcurrent docs\n', 'docs')),
        run('S3', 'index.html changed after QA', after_tests=tamper('<!-- not tested -->'), expect='publish_blocked'),
        run('S4', 'main changed only index.html', after_tests=foreign_index, expect='publish_blocked'),
        run('S5', 'staging differs from QA', before_stage=tamper('<!-- staged, not tested -->'), expect='stage'),
        run('S6', 'Pages serves other bytes', pages=foreign_pages, expect='verify'),
        run('S7', 'Omega hook in normal index', inject='<script>window.mmOmegaSkills=1</script>', expect='preview'),
        run('S8', 'retired tk-track marker', inject='<i class="tk-track"></i>', expect='build'),
        run('S9', 'nothing new to commit', skip_record=True),
        run('S10', 'nothing new, main changed index.html', skip_record=True, after_tests=foreign_index, expect='publish_blocked'),
        run('S11', 'failure record after a blocked bot commit (stale source, main changed index.html)',
            setup=stale_source, after_tests=foreign_index, expect='publish_blocked'),
        run('S12', 'failure record without main advancing (stale source, index.html changed after QA)',
            setup=stale_source, after_tests=tamper('<!-- not tested -->'), expect='publish_blocked'),
        run('S13', 'concurrent QA_STATUS.md update', after_tests=lambda d: sb.push_change(d, 'docs/QA_STATUS.md', '\nother run\n', 'qa status'),
            extra=qa_status_is_ours),
        run('S14', 'HTML-only push to main after publication', after_stage=foreign_index, expect='confirm'),
        run('S15', 'literal style-sources marker', inject='/*__STYLE_SOURCES__*/', expect='build'),
        run('S16', 'main advanced to exactly the tested HTML (strict: retry)', setup=stale_source, after_tests=to_tested,
            expect='publish_blocked'),
    ]
    for sid, title, verdict, trace, problems in results:
        print(f'{sid:<4} {verdict:<22} {title}')
        print(f'      steps: {trace}')
        for p in problems:
            print(f'      - {p}')
    if args.keep:
        print('kept', base)
    else:
        remove_tree(base)
    print('ALL EXPECTATIONS MET' if all(oks) else 'EXPECTATIONS FAILED')
    return 0 if all(oks) else 1


def check(sb, d, source, tested, expect, failed, trace, before_failure):
    """Return the list of violated expectations (empty = the run behaved as required)."""
    problems = []
    log = sb.origin(d, 'log', '--format=%H %s', f'{source}..main').stdout.splitlines()
    for line in log:
        commit, subject = line.split(' ', 1)
        parent = sb.origin(d, 'rev-parse', commit + '^').stdout.strip()
        changed = set(sb.origin(d, 'diff-tree', '--no-commit-id', '--name-only', '-r', parent, commit).stdout.split())
        index_now = sha(sb.origin(d, 'show', commit + ':index.html', binary=True).stdout)
        index_parent = sha(sb.origin(d, 'show', parent + ':index.html', binary=True).stdout)
        if subject.startswith(BOT):
            if not changed <= {'index.html', 'docs/QA_STATUS.md'}:
                problems.append(f'bot commit {commit[:7]} changes {sorted(changed)}')
            if index_now != tested:
                problems.append(f'bot commit {commit[:7]} puts an untested index.html on main')
        if subject.startswith(RECORD):
            if changed != {'docs/CI_FAILURE.md'}:
                problems.append(f'failure record {commit[:7]} changes {sorted(changed)}')
            if index_now != index_parent:
                problems.append(f'failure record {commit[:7]} changes index.html')
    main_index = sha(sb.origin(d, 'show', 'main:index.html', binary=True).stdout)
    bots = [line for line in log if line.split(' ', 1)[1].startswith(BOT)]
    if expect == 'publish':
        if failed:
            problems.append(f'expected publication, stopped at {failed}')
        else:
            site = d / 'runner' / '_site' / 'index.html'
            if not tested or main_index != tested or not site.exists() or sha(site.read_bytes()) != tested:
                problems.append('main/_site do not hold the tested bytes')
    elif expect == 'publish_blocked':
        if failed != 'publish':
            problems.append(f'expected the publish step to stop the run, stopped at {failed or "nothing"}')
        if bots:
            problems.append('a bot commit reached main although publication was refused')
        if main_index != before_failure:
            problems.append('the failure record changed index.html on main')
    else:
        if failed != expect:
            problems.append(f'expected {expect} to stop the run, stopped at {failed or "nothing"}')
        if expect in ('build', 'preview') and bots:
            problems.append('a bot commit reached main although the build was refused')
        if expect == 'confirm' and main_index == tested:
            problems.append('scenario did not change main')
    if failed and failed != 'verify' and 'failure=' not in ' '.join(trace):
        problems.append('failure record did not run')
    return problems


if __name__ == '__main__':
    sys.exit(main())
