// D10 reviews of the integration (P1-01, v1 and v2): the rebuild workflow must publish exactly the
// index.html that passed QA, and no path of the workflow may push the runner's local history. Static
// guard for CI; the behavioural emulation (negative scenarios against throw-away Git repositories,
// including the failure record) is tools/ci/emulate_rebuild_publish.py.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const workflow=fs.readFileSync('.github/workflows/rebuild-market-moves.yml','utf8').replace(/\r\n/g,'\n');

function step(name){
  const start=workflow.indexOf('- name: '+name+'\n');
  assert.ok(start>=0,'step not found: '+name);
  const next=workflow.indexOf('\n      - ',start+1),job=workflow.indexOf('\n  deploy:',start+1);
  const ends=[next,job].filter(i=>i>start);
  return workflow.slice(start,ends.length?Math.min(...ends):undefined);
}
const pushing=['Publish generated index','Record failed build gate'];

test('P1-01 no negated command can be masked under bash -e',()=>{
  const negated=workflow.split('\n').filter(line=>/^\s+!\s/.test(line));
  assert.deepEqual(negated,[],'use if ...; then exit 1; fi instead of "! cmd"');
});

test('P2-04 v2 the retired style marker is searched literally',()=>{
  const build=step('Build single-file app');
  assert.match(build,/if grep -Fq '\/\*__STYLE_SOURCES__\*\/' index\.html; then/);
  assert.doesNotMatch(build,/__STYLE_SOURCES__\\\\\*/,'no regex escapes that stop matching the literal marker');
});

test('P1-01 the tested index.html hash is pinned once, right after the build checks',()=>{
  const build=step('Build single-file app');
  assert.match(build,/tested_sha256="\$\(sha256sum index\.html \| cut -d' ' -f1\)"/);
  assert.match(build,/echo "index_sha256=\$tested_sha256" >> "\$GITHUB_OUTPUT"/);
  assert.match(build,/echo "TESTED_INDEX_SHA256=\$tested_sha256" >> "\$GITHUB_ENV"/);
  assert.match(workflow,/index_sha256: \$\{\{ steps\.build_site\.outputs\.index_sha256 \}\}/);
  assert.equal((workflow.match(/>> "\$GITHUB_ENV"/g)||[]).length,1,'only the build step may set the pinned hash');
});

test('P1-01 v2 no step pushes the runner history: one commit on the fetched remote tip, explicit files only',()=>{
  assert.doesNotMatch(workflow,/git add (-A|--all|\.)(\s|$)/,'no broad git add');
  for(const name of pushing){
    const body=step(name);
    assert.doesNotMatch(body,/git rebase/,name+': no rebase of local commits');
    assert.doesNotMatch(body,/HEAD:main/,name+': never push HEAD');
    assert.doesNotMatch(body,/git (add|commit) /,name+': no commit of the working tree');
    assert.match(body,/git fetch origin main/,name);
    assert.match(body,/base="\$\(git rev-parse origin\/main\)"/,name+': builds on the fetched tip');
    assert.match(body,/GIT_INDEX_FILE="\$tmp_index" git read-tree "\$base"/,name);
    assert.match(body,/commit="\$\(git commit-tree "\$tree" -p "\$base" -m /,name+': exactly one parent, the remote tip');
    assert.match(body,/test "\$\(git rev-list --count "\$base\.\.\$commit"\)" = 1/,name);
    assert.match(body,/outside="\$\(outside_allowed "\$base" "\$commit"\)"/,name+': the commit may only touch the allowed files');
    assert.match(body,/git push origin "\$commit:refs\/heads\/main"/,name+': pushes that single commit');
  }
  assert.match(step('Publish generated index'),/allowed='docs\/QA_STATUS\.md index\.html'/);
  assert.match(step('Record failed build gate'),/allowed='docs\/CI_FAILURE\.md'/);
});

test('P1-01 publish refuses a changed index.html on main and pushes only the pinned bytes',()=>{
  const publish=step('Publish generated index');
  assert.ok(publish.indexOf('if ! pinned index.html; then')<publish.indexOf('git commit-tree'),'hash check before building the commit');
  assert.match(publish,/git diff --quiet "\$GITHUB_SHA" origin\/main -- index\.html/);
  assert.match(publish,/main changed index\.html since checkout[^\n]*\n\s+return 1/);
  assert.match(publish,/fresh \|\| exit 1/);
  const check=publish.indexOf('committed_pinned "$commit"'),push=publish.indexOf('git push origin "$commit:refs/heads/main"');
  assert.ok(check>0&&check<push,'the commit carries the tested index.html before it is pushed');
});

test('P1-01 v2 the failure record keeps index.html of the remote tip and only adds CI_FAILURE.md',()=>{
  const failure=step('Record failed build gate');
  assert.match(failure,/if: failure\(\)/);
  assert.match(failure,/test "\$\(git rev-parse "\$commit:index\.html"\)" = "\$\(git rev-parse "\$base:index\.html"\)"/);
  const check=failure.indexOf('git rev-parse "$commit:index.html"'),push=failure.indexOf('git push origin "$commit:refs/heads/main"');
  assert.ok(check>0&&check<push,'index.html is compared before the push');
});

test('P1-01 v2 staging, the final main check and the public check compare the exact tested bytes',()=>{
  const stage=step('Stage verified site for Pages');
  assert.match(stage,/sha256sum _site\/index\.html \| cut -d' ' -f1\)" != "\$TESTED_INDEX_SHA256"/);
  const confirm=step('Confirm main still holds the tested index.html');
  assert.match(confirm,/if: steps\.publish_site\.outputs\.published == 'true'/);
  assert.match(confirm,/git fetch origin main/);
  assert.match(confirm,/git show origin\/main:index\.html \| sha256sum \| cut -d' ' -f1\)" != "\$TESTED_INDEX_SHA256"/);
  const order=['Stage verified site for Pages','Confirm main still holds the tested index.html','Upload verified GitHub Pages artifact']
    .map(name=>workflow.indexOf('- name: '+name+'\n'));
  assert.deepEqual([...order].sort((a,b)=>a-b),order,'confirm runs after staging and before the Pages upload');
  const verify=step('Verify the public site serves the static SP banner');
  assert.match(verify,/EXPECTED_INDEX_SHA256: \$\{\{ needs\.compile\.outputs\.index_sha256 \}\}/);
  assert.match(verify,/curl [^\n]*-o pages\.html/);
  assert.match(verify,/sha256sum pages\.html \| cut -d' ' -f1\)" = "\$EXPECTED_INDEX_SHA256"/);
});

test('P1-01 triggers, permissions and the Pages-only artifact are unchanged',()=>{
  assert.match(workflow,/on:\n  push:\n    branches: \[main\]\n    paths:\n      - 'build\.py'\n      - 'src\/\*\*'\n      - 'tests\/\*\*'\n      - '\.github\/workflows\/rebuild-market-moves\.yml'\n  workflow_dispatch:\n/);
  assert.match(workflow,/\npermissions:\n  contents: write\n/);
  assert.match(workflow,/permissions:\n      contents: read\n      pages: write\n      id-token: write\n/);
  assert.doesNotMatch(workflow,/secrets\./);
  assert.match(step('Stage verified site for Pages'),/= "\.nojekyll index\.html "/);
});
