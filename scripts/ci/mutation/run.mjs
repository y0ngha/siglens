/**
 * PR 변경 줄 뮤테이션 리뷰 실행기. 항상 exit 0으로 끝난다(권고용이라 PR을 막지 않는다).
 *
 * 흐름: 변경 줄 구간(base..head) -> 대상 파일 -> 범위(전체 또는 증분) -> 대상별 관련 테스트 -> Stryker ->
 * 생존 변형 선택 -> `<out-dir>/review-payload.json`. 코멘트를 올리는 일은 워크플로의 publish 단계가 맡는다.
 *
 * 사용
 *   node scripts/ci/mutation/run.mjs --base <sha|ref> [--head <sha|ref|WORKTREE>] [--state-file <json>]
 *       [--out-dir reports/mutation] [--max-files 30] [--concurrency <n>] [--dry-run]
 *
 *   --head를 생략하거나 WORKTREE로 두면 base와 작업 트리(커밋하지 않은 변경 포함)를 비교한다.
 *   --dry-run은 Stryker 결과로 올라갈 줄 코멘트와 요약을 JSON으로 출력한다(GitHub에는 아무것도 쓰지 않는다).
 *   --state-file은 워크플로가 이전 실행 체크포인트로 만든 `{ previous, survivorFiles }`다.
 */
import { execFileSync, spawn } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { constants, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClosureIndex } from '../../lib/moduleClosure.mjs';
import { parseDiffRanges, toMutateEntries } from './diffRanges.mjs';
import { createRelatedTestFinder, parseVitestList } from './relatedTests.mjs';
import { commentBody, summaryBody } from './reviewComments.mjs';
import { resolveScope } from './reviewScope.mjs';
import { selectSurvivors } from './selectSurvivors.mjs';
import { buildStrykerConfig } from './strykerConfig.mjs';
import { IGNORER_MODULE_PATH, IGNORER_PLUGIN_NAME } from './strykerIgnorer.mjs';
import { initialRunFailures } from './strykerOutput.mjs';
import {
    escapeGlob,
    isMutationTarget,
    isRepositoryGuard,
    planMutationRun,
} from './targets.mjs';

const ROOT = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../..'
);
export const DEFAULT_MAX_FILES = 30;
const WORKTREE = 'WORKTREE';

export function parseArgs(argv) {
    const options = {
        base: undefined,
        head: WORKTREE,
        stateFile: undefined,
        outDir: 'reports/mutation',
        maxFiles: DEFAULT_MAX_FILES,
        concurrency: undefined,
        dryRun: false,
    };
    const valueOf = (flag, i) => {
        const value = argv[i + 1];
        if (!value || value.startsWith('--'))
            throw new Error(`${flag}에 값이 필요하다.`);
        return value;
    };
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === '--dry-run') options.dryRun = true;
        else if (arg === '--base') options.base = valueOf(arg, i++);
        else if (arg === '--head') options.head = valueOf(arg, i++);
        else if (arg === '--state-file') options.stateFile = valueOf(arg, i++);
        else if (arg === '--out-dir') options.outDir = valueOf(arg, i++);
        else if (arg === '--max-files' || arg === '--concurrency') {
            const n = Number(valueOf(arg, i++));
            if (!Number.isInteger(n) || n < 1)
                throw new Error(`${arg}는 1 이상의 정수여야 한다.`);
            options[arg === '--max-files' ? 'maxFiles' : 'concurrency'] = n;
        } else throw new Error(`알 수 없는 인자: ${arg}`);
    }
    if (!options.base) throw new Error('--base가 필요하다.');
    // git 옵션으로 읽히는 값을 막는다.
    for (const ref of [options.base, options.head])
        if (ref.startsWith('-')) throw new Error(`잘못된 ref: ${ref}`);
    return options;
}

const git = args =>
    execFileSync('git', args, {
        cwd: ROOT,
        encoding: 'utf8',
        maxBuffer: 256 * 1024 * 1024,
    });

/** base와 head(또는 작업 트리) 사이에서 바뀐 제품 코드의 줄 구간. */
export function collectChangedRanges({ base, head }, runGit = git) {
    const refs = head === WORKTREE ? [base] : [base, head];
    const diff = runGit([
        'diff',
        '-U0',
        '--no-renames',
        '--diff-filter=ACMR',
        ...refs,
        '--',
        'src',
    ]);
    return new Map(
        [...parseDiffRanges(diff)].filter(([file]) => isMutationTarget(file))
    );
}

const readJson = file => {
    try {
        return JSON.parse(readFileSync(file, 'utf8'));
    } catch {
        return undefined;
    }
};

const FORWARDED_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];

/** 자식이 끝난 뒤 남은 출력을 기다리는 상한. 테스트에서도 쓰려고 export한다. */
export const OUTPUT_DRAIN_MS = 5_000;

/** 종료 전에 콘솔로 나갈 출력이 비워지기를 기다리는 상한. 테스트에서도 쓰려고 export한다. */
export const FLUSH_MS = 5_000;

/** promise가 끝나거나 `ms`가 지날 때까지 기다린다. */
const waitUpTo = (promise, ms) =>
    new Promise(resolve => {
        const timer = setTimeout(resolve, ms);
        promise.then(() => {
            clearTimeout(timer);
            resolve();
        });
    });

/**
 * 콘솔에 쓴 출력이 모두 나갈 때까지 기다린다. 파이프 쓰기는 대기열에 남을 수 있어 바로 `process.exit`하면 로그
 * 끝이 잘린다. 막힌 출력이 잡을 붙들지 않게 상한을 둔다. 테스트에서도 쓰려고 export한다.
 *
 * @param {{
 *   write(chunk: string, done: () => void): unknown,
 *   on(event: 'error', listener: () => void): unknown,
 * }[]} [sinks]
 */
export function flushOutput(sinks = [process.stdout, process.stderr]) {
    // 닫힌 출력에 쓰면 나는 error 이벤트는 받아서 버린다. 받지 않으면 프로세스가 죽는다.
    sinks.forEach(sink => sink.on('error', () => {}));
    return waitUpTo(
        Promise.all(
            sinks.map(sink => new Promise(resolve => sink.write('', resolve)))
        ),
        FLUSH_MS
    );
}

/** 자식의 출력 스트림을 콘솔에 그대로 흘리면서 모은다. 돌려주는 함수는 지금까지 모은 글을 준다. */
function teeOutput(stream, sink) {
    // spawn이 바로 실패하면 스트림이 없을 수 있다. 원래 오류는 error 이벤트가 알린다.
    if (!stream) return () => '';
    const chunks = [];
    // 콘솔을 읽던 쪽이 먼저 끝나면(EPIPE) 그 출력에는 그만 쓰고 모으기만 한다. 오류를 받지 않으면 실행기가 죽어
    // payload와 임시 디렉터리 정리를 놓친다.
    const closed = new AbortController();
    sink.on('error', () => closed.abort());
    // 여러 바이트 글자가 청크 경계에서 깨지지 않게 스트림이 디코딩한다.
    stream.setEncoding('utf8');
    stream.on('data', chunk => {
        chunks.push(chunk);
        if (!closed.signal.aborted) sink.write(chunk);
    });
    return () => chunks.join('');
}

/**
 * node 자식 프로세스를 돌리고 종료 코드와 출력을 돌려준다. 출력은 그대로 콘솔에도 보인다.
 * 신호는 자식에게 넘기고 부모는 살아남는다. 신호로 끝나면 Stryker가 sandbox를 지우지 않으므로 부모가 그 뒤에 지운다.
 * 테스트에서도 쓰려고 export한다. `deps`는 테스트에서만 바꾼다.
 *
 * @param {string[]} args
 * @param {Record<string, string>} [env]
 * @param {{
 *   sinks?: {
 *     stdout: { write(chunk: string): unknown, on(event: 'error', listener: () => void): unknown },
 *     stderr: { write(chunk: string): unknown, on(event: 'error', listener: () => void): unknown },
 *   },
 *   spawnChild?: (...args: any[]) => any,
 * }} [deps]
 */
export async function runNode(
    args,
    env = {},
    { sinks = process, spawnChild = spawn } = {}
) {
    const child = spawnChild(process.execPath, args, {
        cwd: ROOT,
        stdio: ['inherit', 'pipe', 'pipe'],
        env: { ...process.env, ...env },
    });
    // spawn 실패는 error 이벤트로 온다. 다른 일을 하기 전에 리스너부터 붙인다.
    const exited = new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', (c, s) => resolve({ code: c, signal: s }));
    });
    const stdout = teeOutput(child.stdout, sinks.stdout);
    const stderr = teeOutput(child.stderr, sinks.stderr);
    const closed = new Promise(resolve => child.once('close', resolve));
    const forward = signal => child.kill(signal);
    FORWARDED_SIGNALS.forEach(signal => process.on(signal, forward));
    try {
        const { code, signal } = await exited;
        // 신호로 끝난 Stryker의 작업 프로세스가 파이프를 쥐고 있으면 close가 오지 않는다. 그래서 상한을 둔다.
        await waitUpTo(closed, OUTPUT_DRAIN_MS);
        return {
            code: code ?? 128 + (constants.signals[signal] ?? 0),
            output: `${stdout()}\n${stderr()}`,
        };
    } finally {
        FORWARDED_SIGNALS.forEach(signal => process.off(signal, forward));
    }
}

/** Stryker를 자식 프로세스로 돌린다. */
function runStryker(configPath, env) {
    const bin = path.join(
        path.dirname(
            createRequire(import.meta.url).resolve(
                '@stryker-mutator/core/package.json'
            )
        ),
        'bin/stryker.js'
    );
    return runNode([bin, 'run', configPath], env);
}

/** Stryker가 실패로 끝난 실행의 payload extras. 초기 테스트 실행이 실패했으면 그 테스트 이름을 함께 싣는다. */
function strykerFailure({ code, output }) {
    const failedTests = initialRunFailures(output);
    return {
        error: `stryker exit ${code}`,
        ...(failedTests.length > 0 && { failedTests }),
    };
}

function listTests() {
    const json = execFileSync(
        'yarn',
        ['vitest', 'list', '--filesOnly', '--json'],
        {
            cwd: ROOT,
            encoding: 'utf8',
            maxBuffer: 256 * 1024 * 1024,
            stdio: ['ignore', 'pipe', 'ignore'],
        }
    );
    return parseVitestList(json, ROOT);
}

/** 실행 결과를 담는 payload의 뼈대. 오류·건너뜀 실행도 같은 모양을 쓴다. */
const emptyPayload = (extras, scope, durationSec) => ({
    survivors: [],
    killedFingerprints: [],
    survivedFingerprints: [],
    survivedFiles: [],
    counts: null,
    extras: { ...extras, durationSec },
    ...(scope && { scope, checkedFiles: [] }),
});

/**
 * sandbox에 남겨야 하는 `dom-forks` 프로젝트 파일. vitest.config.ts가 그 목록의 파일이 없으면 설정 로딩에서 던지므로
 * Stryker가 테스트 파일을 지운 sandbox에서도 남긴다. 설정에 그 프로젝트가 있는데 목록이 비면 프로젝트 이름이나
 * 구성이 바뀐 것이라, Stryker의 모호한 실패 대신 여기서 분명히 알린다.
 */
export function domForksFiles(tests, configSource) {
    const files = tests.filter(t => t.project === 'dom-forks').map(t => t.file);
    if (files.length === 0 && /name:\s*'dom-forks'/.test(configSource ?? ''))
        throw new Error(
            "vitest.config.ts에 'dom-forks' 프로젝트가 있는데 vitest list에 그 파일이 없다. 프로젝트 이름이나 목록이 바뀌었으면 run.mjs의 domForksFiles를 함께 고친다."
        );
    return files;
}

/**
 * 리뷰 한 번을 돌려 payload를 만든다. 둘째 인자는 밖과 닿는 단계(git, 테스트 목록, Stryker)이고 테스트에서만 바꾼다.
 */
export async function runReview(
    options,
    { runGit = git, list = listTests, stryker = runStryker } = {}
) {
    const startedAt = Date.now();
    const seconds = () => Math.round((Date.now() - startedAt) / 1000);
    const state = options.stateFile ? readJson(options.stateFile) : undefined;
    const rangesByFile = collectChangedRanges(options, runGit);
    const targets = [...rangesByFile.keys()]
        .filter(file => existsSync(path.join(ROOT, file)))
        .sort();
    if (targets.length === 0)
        return emptyPayload({ skippedReason: 'no-targets' }, null, seconds());

    const index = createClosureIndex(ROOT);
    const tests = list();
    const finder = createRelatedTestFinder({
        root: ROOT,
        testFiles: tests.map(t => t.file),
        index,
    });
    const relatedTests = target => finder(target).tests;
    const scope = resolveScope({
        targets,
        head: options.head,
        state,
        deps: {
            runGit,
            readFile: rel => readFileSync(path.join(ROOT, rel), 'utf8'),
            exists: rel => existsSync(path.join(ROOT, rel)),
            relatedTests,
        },
    });
    const plan = planMutationRun(
        new Map(scope.files.map(target => [target, relatedTests(target)])),
        test => readFileSync(path.join(ROOT, test), 'utf8')
    );
    const untested =
        plan.untested.length > 0 ? { untestedFiles: plan.untested } : {};
    console.log(
        `mutation review ${scope.mode}: 대상 ${plan.mutate.length}개, 테스트 ${plan.testFiles.length}개, 테스트 없음 ${plan.untested.length}개`
    );
    for (const target of plan.mutate)
        console.log(
            `  ${target} (테스트 ${plan.testsByTarget.get(target).length}개)`
        );
    if (plan.sourceReadingTests.length > 0)
        console.log(
            `소스를 문자열로 읽는 테스트 ${plan.sourceReadingTests.length}개는 뺐다.`
        );
    const guardCount = tests.filter(t => isRepositoryGuard(t.file)).length;
    if (guardCount > 0)
        console.log(
            `저장소 가드 테스트 ${guardCount}개는 후보에서 뺐다(실제 작업 트리를 검사해 sandbox에서는 맞지 않는다).`
        );

    if (plan.mutate.length > options.maxFiles)
        return emptyPayload(
            {
                skippedReason: 'too-many-files',
                fileLimit: {
                    total: plan.mutate.length,
                    limit: options.maxFiles,
                },
                ...untested,
            },
            scope,
            seconds()
        );
    if (plan.mutate.length === 0)
        return emptyPayload(
            { skippedReason: 'no-targets', ...untested },
            scope,
            seconds()
        );

    const outDir = path.resolve(ROOT, options.outDir);
    const reportFile = path.join(outDir, 'mutation.json');
    mkdirSync(outDir, { recursive: true });
    rmSync(reportFile, { force: true });
    const configDir = mkdtempSync(path.join(tmpdir(), 'siglens-stryker-'));
    const tempDirName = `.stryker-tmp-${path.basename(configDir)}`;
    try {
        const configPath = path.join(configDir, 'stryker.config.json');
        const config = buildStrykerConfig({
            mutate: toMutateEntries(
                new Map(plan.mutate.map(t => [t, rangesByFile.get(t)])),
                escapeGlob
            ),
            testFiles: plan.testFiles,
            // vitest.config.ts는 dom-forks 목록의 파일이 없으면 설정 로딩에서 던진다.
            keepFiles: domForksFiles(
                tests,
                readFileSync(path.join(ROOT, 'vitest.config.ts'), 'utf8')
            ),
            ignorerModulePath: IGNORER_MODULE_PATH,
            ignorerName: IGNORER_PLUGIN_NAME,
            reportFile,
            tempDirName,
            concurrency: options.concurrency,
        });
        writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
        // Stryker 러너는 vm 풀을 검증하지 않았다. dom 프로젝트도 vmForks 대신 forks로 돈다.
        // @parcel/watcher 네이티브 애드온은 Stryker 러너에서 두 번 로드되면 Linux에서 죽는다(vitest.config.ts 참고).
        const result = await stryker(configPath, {
            SIGLENS_VITEST_DOM_POOL: 'forks',
            SIGLENS_VITEST_STUB_PARCEL_WATCHER: '1',
        });
        if (result.code !== 0)
            return emptyPayload(
                { ...strykerFailure(result), ...untested },
                scope,
                seconds()
            );
        const report = readJson(reportFile);
        if (!report)
            return emptyPayload(
                { error: '뮤테이션 리포트가 없습니다', ...untested },
                scope,
                seconds()
            );
        const { selected, ...picked } = selectSurvivors(report);
        return {
            ...picked,
            survivors: selected,
            checkedFiles: plan.mutate,
            extras: { ...untested, durationSec: seconds() },
            scope,
        };
    } finally {
        rmSync(configDir, { recursive: true, force: true });
        rmSync(path.join(ROOT, tempDirName), { recursive: true, force: true });
    }
}

/** dry-run 출력: GitHub에 올렸을 줄 코멘트와 요약. */
export const renderDryRun = payload => ({
    summary: summaryBody(payload),
    comments: payload.survivors.map(s => ({
        path: s.file,
        line: s.line,
        body: commentBody(s),
    })),
    payload,
});

async function main() {
    const options = parseArgs(process.argv.slice(2));
    const payload = await runReview(options).catch(error =>
        emptyPayload(
            { error: error instanceof Error ? error.message : String(error) },
            null,
            0
        )
    );
    if (options.dryRun) {
        console.log(JSON.stringify(renderDryRun(payload), null, 2));
        return;
    }
    const outDir = path.resolve(ROOT, options.outDir);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(
        path.join(outDir, 'review-payload.json'),
        JSON.stringify(payload, null, 2)
    );
}

if (
    process.argv[1] &&
    path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
    main()
        .catch(error => console.error(error))
        .finally(async () => {
            await flushOutput();
            process.exit(0);
        });
}
