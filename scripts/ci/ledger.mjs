#!/usr/bin/env node
/**
 * PR CI의 게이트 통과 기록(ledger).
 *
 * 같은 PR에 다시 push했을 때, 앞선 실행이 통과시킨 게이트를 이번 변경이 건드리지 않으면 다시 돌리지
 * 않는다. 통과만 재사용한다(실패는 기록하지 않는다).
 *
 * - 기록: 게이트를 판정하는 집계 잡(`ci-required`·`e2e-required`)이 게이트 결과로 ledger를 만들어
 *   artifact(`<게이트>-ledger`)로 올린다. 재사용으로 건너뛴 게이트는 원래 통과한 시점을 유지한다.
 * - 재사용: 감지 잡(`changes`)이 같은 PR(번호·head 저장소)의 앞선 실행에서 ledger를 찾는다. 그 실행의 head가
 *   ledger의 head와 같고, 지문(이 스크립트·해석기·path-filters·워크플로·gate-ledger action)이 같을 때만 쓴다.
 *   통과 시점 이후 바뀐 파일을 게이트의 분류기로 다시 판정해 전부 무관하면 그 게이트를 건너뛴다.
 * - 바뀐 파일은 `diff(통과 시점 head, 지금 head) ∪ diff(통과 시점 base, 지금 base)`다. CI는 PR의 merge 커밋을
 *   돌리므로 base만 움직여도 판정 대상이 바뀐다. head·base는 그 merge 커밋의 부모에서 읽는다. 어느 커밋이든
 *   가져오지 못하면 재사용하지 않는다. 무엇이든 실패하면 재사용하지 않는 쪽(다시 돌리기)으로 간다.
 *
 * 신뢰 경계: 이 스크립트와 해석기는 PR의 base 사본에서 실행한다(action이 `git archive`로 꺼낸다). base에 없으면
 * (도입 PR) 재사용하지 않는다. action 파일과 워크플로는 PR 쪽 것이 돌지만 지문에 들어가므로, 그것을 바꾼 PR은
 * 앞선 기록을 쓰지 못한다. 같은 PR의 앞선 실행이 남긴 artifact는 그 PR이 만든 것이라 위조까지 막지는 못한다 —
 * 같은 저장소의 PR만 대상이고(포크 PR 제외), 재사용은 시간을 아낄 뿐이며 야간 전체 실행이 master를 따로 판정한다.
 *
 * 의존성 없이 Node와 git, gh만으로 돈다.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClosureIndex } from '../lib/moduleClosure.mjs';

export const SCHEMA = 1;

/**
 * `.github/path-filters.yml`을 읽는다. 감지 잡은 의존성을 설치하지 않으므로 YAML 라이브러리 없이, 이 파일이
 * 쓰는 형태만 다룬다: 최상위 `키:`(뒤에 `&앵커` 또는 `*별칭`), 그 아래 `- '문자열'`·`- *별칭` 목록, 주석.
 * dorny/paths-filter처럼 목록 안의 별칭 목록은 펼친다. 다른 형태가 나오면 던진다(조용히 틀리지 않게).
 * 단위 테스트가 실제 파일을 `yaml` 패키지로 읽은 결과와 같은지 확인한다.
 */
export function parsePathFilters(text) {
    // CONVENTIONS.md#CP-6 예외: 줄마다 "지금 채우는 키"가 바뀌는 상태 기계라, 불변 형태로 쓰면 줄마다 결과 전체를
    // 복사한다. 파일이 작아 비용 문제는 아니지만 읽는 순서 그대로 쓰는 편이 규칙을 따라가기 쉽다.
    const anchors = {};
    const result = {};
    let current = null;
    for (const raw of text.split('\n')) {
        const line = raw.replace(/\s+#.*$/, '').replace(/^#.*$/, '');
        if (line.trim() === '') continue;
        const key =
            /^([A-Za-z0-9_-]+):\s*(?:&([A-Za-z0-9_-]+)|\*([A-Za-z0-9_-]+))?\s*$/.exec(
                line
            );
        if (key) {
            const [, name, anchor, alias] = key;
            if (alias) {
                if (!anchors[alias]) throw new Error(`unknown alias *${alias}`);
                result[name] = [...anchors[alias]];
                current = null;
            } else {
                result[name] = [];
                current = name;
                if (anchor) anchors[anchor] = result[name];
            }
            continue;
        }
        const item =
            /^\s+-\s*(?:'([^']*)'|"([^"]*)"|\*([A-Za-z0-9_-]+))\s*$/.exec(line);
        if (item && current) {
            const [, single, double, alias] = item;
            if (alias) {
                if (!anchors[alias]) throw new Error(`unknown alias *${alias}`);
                result[current].push(...anchors[alias]);
            } else result[current].push(single ?? double);
            continue;
        }
        throw new Error(`unsupported path-filters line: ${raw}`);
    }
    return result;
}

/** path-filters 형식의 glob을 정규식으로. dorny/paths-filter(picomatch, dot:true)와 같은 뜻으로 쓰는 형태만 다룬다. */
export function globToRegExp(glob) {
    const body = glob.replace(/\*\*\/|\*\*|\*|\?|[.+^${}()|[\]\\]/g, token => {
        if (token === '**/') return '(?:.*/)?';
        if (token === '**') return '.*';
        if (token === '*') return '[^/]*';
        if (token === '?') return '[^/]';
        return `\\${token}`;
    });
    return new RegExp(`^${body}$`);
}

export const matchesAny = (file, globs) =>
    globs.some(glob => globToRegExp(glob).test(file));

/**
 * 게이트별 "이 파일만 바뀌었으면 다시 판정할 필요가 없다" 분류기. 애매하면 관련 있는 쪽(다시 돌리기)으로 둔다.
 *
 * - static(타입·린트·포맷·i18n·skills): path-filters의 `ci_irrelevant`(문서 등). skills 파일은 .md라도 관련 있다.
 * - e2e(빌드 + Playwright + `*.db.test.ts`): `e2e_irrelevant`에 더해 단위 테스트 코드(`__tests__/` 아래 코드 파일)도
 *   무관하다. 단 다음은 관련 있다.
 *   - DB 테스트와 e2e 코드의 closure에 든 파일(`e2eTestInputs().files`).
 *   - `__tests__/` 아래 코드가 아닌 파일(픽스처 json·sql 등): DB 테스트가 fs로 읽을 수 있다.
 *   - closure에 경로를 다 알 수 없는 입력이 있으면(`e2eTestInputs().opaque`) `__tests__/` 아래 전부.
 *   - vitest 설정·셋업: path-filters는 무관으로 두지만 e2e 잡이 `yarn test .db.test.ts`로 DB 테스트를 돌린다.
 */
const CODE_FILE = /\.(?:[cm]?[jt]sx?)$/;
const VITEST_INPUT = /^vitest\.(?:config|setup\..+)\.ts$/;

export function isIrrelevant(gate, file, { filters, e2eInputs }) {
    if (gate === 'static')
        return (
            matchesAny(file, filters.ci_irrelevant) &&
            !matchesAny(file, filters.skills)
        );
    if (gate === 'e2e') {
        if (VITEST_INPUT.test(file)) return false;
        if (matchesAny(file, filters.e2e_irrelevant)) return true;
        return (
            /(^|\/)__tests__\//.test(file) &&
            CODE_FILE.test(file) &&
            !e2eInputs.opaque &&
            !e2eInputs.files.has(file)
        );
    }
    throw new Error(`unknown gate ${gate}`);
}

/** e2e 잡이 읽는 테스트 쪽 파일(DB 테스트와 e2e/ 코드의 closure)과, 그 closure에 정할 수 없는 입력이 있는지. */
export function e2eTestInputs(root) {
    const tracked = execFileSync('git', ['ls-files'], {
        cwd: root,
        encoding: 'utf8',
    })
        .split('\n')
        .filter(Boolean);
    const starts = tracked.filter(
        file =>
            /\.db\.test\.[cm]?[jt]sx?$/.test(file) ||
            (file.startsWith('e2e/') && CODE_FILE.test(file))
    );
    const index = createClosureIndex(root);
    const closures = starts.map(start => index.closure(start));
    return {
        files: new Set(closures.flatMap(closure => closure.files)),
        opaque: closures.some(closure => closure.reasons.length > 0),
    };
}

export function fingerprint(root, files) {
    const hash = createHash('sha256').update(`schema ${SCHEMA}\n`);
    for (const file of files) {
        hash.update(`\n${file}\n`);
        hash.update(
            existsSync(path.join(root, file))
                ? readFileSync(path.join(root, file))
                : 'missing'
        );
    }
    return hash.digest('hex');
}

const git = (root, args) =>
    execFileSync('git', args, {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
    });

/** 커밋이 없으면 가져와 본다. 끝내 없으면 false. */
function ensureCommit(root, sha) {
    try {
        git(root, ['cat-file', '-e', `${sha}^{commit}`]);
        return true;
    } catch {
        try {
            git(root, ['fetch', '--no-tags', '--depth=1', 'origin', sha]);
            return true;
        } catch {
            return false;
        }
    }
}

const changedBetween = (root, from, to) =>
    from === to
        ? []
        : git(root, ['diff', '--name-only', '--no-renames', from, to])
              .split('\n')
              .filter(Boolean);

/**
 * 게이트마다 재사용할지 정한다.
 * @returns {Record<string, {carry: boolean, reason: string, verified?: object}>}
 */
export function decide({
    root,
    ledger,
    gates,
    head,
    base,
    fingerprint: fp,
    filters,
}) {
    const trusted = ledger?.schema === SCHEMA && ledger.fingerprint === fp;
    const e2eInputs =
        trusted && gates.includes('e2e')
            ? e2eTestInputs(root)
            : { files: new Set(), opaque: true };
    const decideGate = gate => {
        const previous = ledger?.gates?.[gate];
        if (!trusted) return { carry: false, reason: 'no trusted ledger' };
        if (!previous)
            return { carry: false, reason: 'gate not verified before' };
        if (
            !ensureCommit(root, previous.head) ||
            !ensureCommit(root, previous.base)
        )
            return { carry: false, reason: 'verified commits unavailable' };
        const changed = [
            ...new Set([
                ...changedBetween(root, previous.head, head),
                ...changedBetween(root, previous.base, base),
            ]),
        ].sort();
        const relevant = changed.filter(
            file => !isIrrelevant(gate, file, { filters, e2eInputs })
        );
        if (relevant.length > 0)
            return {
                carry: false,
                reason: `relevant change: ${relevant.slice(0, 5).join(', ')}${relevant.length > 5 ? ` (+${relevant.length - 5})` : ''}`,
            };
        return {
            carry: true,
            reason: `${changed.length} file(s) changed since ${previous.head.slice(0, 7)}, none relevant`,
            verified: previous,
        };
    };
    return Object.fromEntries(gates.map(gate => [gate, decideGate(gate)]));
}

/**
 * 이번 실행의 ledger. 통과한 게이트는 이번 head·base로, 재사용한 게이트는 원래 기록으로 남긴다.
 * @param {{
 *   head: string,
 *   base: string,
 *   fingerprint: string,
 *   outcomes: Record<string, string>,
 *   carried: Record<string, {head: string, base: string}>,
 * }} input `outcomes`는 게이트 → 'success' | 'failure' | 'skipped' | 'cancelled'.
 */
export function buildLedger({
    head,
    base,
    fingerprint: fp,
    outcomes,
    carried,
}) {
    const recordOf = (gate, outcome) => {
        if (carried[gate] && outcome === 'skipped') return carried[gate];
        return outcome === 'success' ? { head, base } : null;
    };
    const gates = Object.fromEntries(
        Object.entries(outcomes).flatMap(([gate, outcome]) => {
            const record = recordOf(gate, outcome);
            return record ? [[gate, record]] : [];
        })
    );
    return { schema: SCHEMA, head, base, fingerprint: fp, gates };
}

/** 지문에 넣는 파일: 판정 규칙을 정하는 것들. 하나라도 바뀌면 앞선 기록을 믿지 않는다. */
export const fingerprintFiles = (toolDir, workflow) => [
    path.join(toolDir, 'ci/ledger.mjs'),
    path.join(toolDir, 'lib/moduleClosure.mjs'),
    '.github/path-filters.yml',
    '.github/actions/gate-ledger/action.yml',
    workflow,
];

/** `--a b --a c` → { a: ['b', 'c'] }. 값 없는 `--flag`는 'true'. */
function parseArgs(argv) {
    const takesValue = i =>
        i + 1 < argv.length && !argv[i + 1].startsWith('--');
    const pairs = argv.flatMap((arg, i) =>
        arg.startsWith('--')
            ? [[arg.slice(2), takesValue(i) ? argv[i + 1] : 'true']]
            : []
    );
    return Object.fromEntries(
        [...new Set(pairs.map(([name]) => name))].map(name => [
            name,
            pairs.filter(([n]) => n === name).map(([, value]) => value),
        ])
    );
}

const one = (args, name) => args[name]?.[0];

const appendOutput = lines => {
    if (process.env.GITHUB_OUTPUT)
        writeFileSync(
            process.env.GITHUB_OUTPUT,
            lines.map(l => `${l}\n`).join(''),
            { flag: 'a' }
        );
};

/** 같은 브랜치의 끝난 PR 실행(최근 20개). 목록을 못 읽으면 `null`. */
function listRuns(gh, repo, workflow, branch) {
    try {
        return JSON.parse(
            gh([
                'api',
                `repos/${repo}/actions/workflows/${workflow}/runs?branch=${encodeURIComponent(branch)}&event=pull_request&status=completed&per_page=20`,
            ])
        ).workflow_runs;
    } catch {
        return null;
    }
}

/** 이 PR(번호·head 저장소)의 실행인가. 브랜치 이름이 같은 다른 PR·포크의 실행은 쓰지 않는다. */
const isRunOfPr = (run, repo, pr) =>
    run.head_repository?.full_name === repo &&
    (run.pull_requests ?? []).some(item => String(item.number) === String(pr));

/**
 * 이 PR의 앞선 실행이 남긴 ledger를 찾아 `<out>/ledger.json`에 둔다. 생산 실행의 head가 ledger의 head와 같을
 * 때만 쓰고, 아니면 빈 객체를 둔다. 무엇이 실패하든 던지지 않는다(재사용하지 않을 뿐이다).
 * @param {{ gh: (args: string[]) => string, repo: string, workflow: string, branch: string, pr: string,
 *   artifact: string, out: string, currentRun: string }} input
 * @returns {string} 무엇을 했는지 한 줄
 */
export function findLedger({
    gh,
    repo,
    workflow,
    branch,
    pr,
    artifact,
    out,
    currentRun,
}) {
    const runs = listRuns(gh, repo, workflow, branch);
    if (runs === null) return 'could not list runs';
    const candidates = runs.filter(
        run => String(run.id) !== String(currentRun) && isRunOfPr(run, repo, pr)
    );
    const file = path.join(out, 'ledger.json');
    for (const run of candidates) {
        try {
            gh([
                'run',
                'download',
                String(run.id),
                '-R',
                repo,
                '-n',
                artifact,
                '-D',
                out,
            ]);
        } catch {
            continue;
        }
        const ledger = readJson(file);
        if (ledger?.head !== run.head_sha) {
            writeFileSync(file, '{}');
            return `run ${run.id}: ledger missing, corrupt or head mismatch, ignored`;
        }
        return `using run ${run.id} (${run.head_sha.slice(0, 7)})`;
    }
    return 'none found';
}

function readJson(file) {
    try {
        return JSON.parse(readFileSync(file, 'utf8'));
    } catch {
        return null;
    }
}

function main(argv) {
    const [command, ...rest] = argv;
    const args = parseArgs(rest);
    const root = process.cwd();
    if (command === 'find') {
        const message = findLedger({
            gh: ghArgs =>
                execFileSync('gh', ghArgs, {
                    encoding: 'utf8',
                    stdio: ['ignore', 'pipe', 'ignore'],
                }),
            repo: process.env.GITHUB_REPOSITORY,
            workflow: one(args, 'workflow'),
            branch: one(args, 'branch'),
            pr: one(args, 'pr'),
            artifact: one(args, 'artifact'),
            out: one(args, 'out'),
            currentRun: process.env.GITHUB_RUN_ID,
        });
        console.log(`ledger: ${message}`);
        return;
    }
    if (command !== 'decide' && command !== 'record') {
        console.error('usage: ledger.mjs find|decide|record ...');
        process.exit(2);
    }
    const toolDir =
        one(args, 'tool') ??
        path.dirname(path.dirname(fileURLToPath(import.meta.url)));
    const fp = fingerprint(
        root,
        fingerprintFiles(toolDir, one(args, 'workflow-file'))
    );
    const head = one(args, 'head');
    const base = one(args, 'base');
    if (command === 'decide') {
        const gates = args.gate ?? [];
        const decisions = decide({
            root,
            ledger: readJson(one(args, 'ledger') ?? ''),
            gates,
            head,
            base,
            fingerprint: fp,
            filters: parsePathFilters(
                readFileSync(
                    path.join(root, '.github/path-filters.yml'),
                    'utf8'
                )
            ),
        });
        const carried = Object.fromEntries(
            Object.entries(decisions)
                .filter(([, d]) => d.carry)
                .map(([gate, d]) => [gate, d.verified])
        );
        writeFileSync(one(args, 'carried-out'), JSON.stringify(carried));
        appendOutput(
            gates.map(
                gate => `${gate}=${decisions[gate].carry ? 'carry' : 'run'}`
            )
        );
        for (const [gate, d] of Object.entries(decisions))
            console.log(
                `ledger ${gate}: ${d.carry ? 'carry' : 'run'} (${d.reason})`
            );
        return;
    }
    if (command === 'record') {
        const outcomes = Object.fromEntries(
            (args.outcome ?? []).map(pair => pair.split('='))
        );
        const ledger = buildLedger({
            head,
            base,
            fingerprint: fp,
            outcomes,
            carried: readJson(one(args, 'carried') ?? '') ?? {},
        });
        writeFileSync(one(args, 'out'), JSON.stringify(ledger, null, 2));
        console.log(JSON.stringify(ledger.gates));
        return;
    }
    console.error('usage: ledger.mjs find|decide|record ...');
    process.exit(2);
}

if (
    process.argv[1] &&
    fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
)
    main(process.argv.slice(2));
