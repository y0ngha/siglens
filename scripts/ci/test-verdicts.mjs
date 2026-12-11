#!/usr/bin/env node
/**
 * 단위 테스트 판정 캐시(verdict cache).
 *
 * 테스트 파일 하나의 판정은 그 파일이 실행 중에 읽는 소스가 같으면 같다. 그래서 테스트 파일마다
 * "import closure(파일 경로와 내용) + 스냅샷 + 전역 입력"을 해시해 키로 삼고, 그 키로 통과한 적이
 * 있으면 다시 돌리지 않는다. 통과만 저장한다(실패는 저장하지 않고, 실패하면 그 키를 지운다).
 *
 * 키가 담지 못하는 입력이 있는 테스트는 캐시하지 않고 항상 돌린다.
 *  - closure 어디에든 파일시스템·하위 프로세스·`process.cwd()`·`import.meta.glob`이 있다(skills 로더,
 *    소스 스캔 가드처럼 읽는 파일이 import 그래프에 나타나지 않는다).
 *  - 경로를 정할 수 없는 동적 import가 있다.
 *  - `src/__tests__/guards/**`(저장소 전체를 훑는다), `*.db.test.ts`(e2e 잡이 DB를 띄워 돌린다).
 * 시각·난수처럼 키 밖에 남는 입력이 있을 수 있으므로, 야간 전체 실행이 캐시 없이 다시 판정해 캐시를
 * 새로 만든다(nightly.yml → ci.yml). PR은 그 캐시를 첫 실행부터 읽는다.
 *
 * 명령:
 *   plan   --tests <vitest list json> --manifest <json> --out <dir> [--disabled]
 *          캐시 적중을 빼고 돌릴 파일 목록(run.txt)·키(keys.json)·요약(summary.json)을 쓴다.
 *   record --keys <keys.json> --manifest <json> --reports <dir> --out <json> [--fresh]
 *          vitest JSON 보고서에서 전부 통과한 파일의 키를 기록하고, 실패한 파일의 키를 지운다.
 *          `--fresh`는 기존 항목을 버리고 이번 보고서만으로 만든다(야간 전체 실행).
 *
 * 의존성 없이 Node만으로 돈다(CI의 계획 잡은 설치 전 상태에서도 돌 수 있어야 한다).
 */
import { createHash } from 'node:crypto';
import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClosureIndex, TEST_ALIASES } from '../lib/moduleClosure.mjs';

/** 키를 만드는 규칙이 바뀌면 올린다. 옛 항목이 모두 무효가 된다. */
export const SCHEMA = 2;

/** 캐시하지 않는 테스트 경로. */
export const ALWAYS_RUN_PATTERNS = [
    /^src\/__tests__\/guards\//,
    /\.db\.test\.[cm]?[jt]sx?$/,
    // isolate:false 레인은 워커 하나에서 여러 파일이 환경을 나눠 쓴다. 판정이 함께 돈 파일에 기대므로
    // 파일 하나의 closure로는 정해지지 않는다(레인 전체가 몇 초라 늘 돌려도 싸다).
    /\.dom-fast\.test\.tsx?$/,
];

/** 모든 테스트 키에 섞이는 전역 입력 파일. 셋업 파일은 프로젝트별로 closure째 넣는다(`PROJECT_SETUP_FILES`). */
export const GLOBAL_INPUT_FILES = [
    'package.json',
    'yarn.lock',
    '.yarnrc.yml',
    '.nvmrc',
    'tsconfig.json',
    'vitest.config.ts',
    // 테스트 잡의 env·실행 플래그·Node 준비가 여기 있다. 바꾸면 전부 다시 돈다.
    '.github/workflows/ci.yml',
    '.github/actions/setup-deps/action.yml',
];

/**
 * 프로젝트별 셋업 파일(vitest.config.ts의 `setupFiles`와 같아야 한다, 테스트가 대조한다).
 *
 * dom 셋업은 렌더를 번역 프로바이더로 감싸 메시지 카탈로그 전체를 불러온다. 셋업을 프로젝트 구분 없이
 * 모든 키에 넣으면 문구 하나만 바뀌어도 카탈로그를 안 쓰는 node 테스트까지 전부 다시 돈다(문구를 고치는
 * PR이 대부분이라 재사용이 0이 됐다). 그래서 테스트가 속한 프로젝트의 셋업만 넣는다.
 */
export const PROJECT_SETUP_FILES = {
    node: ['vitest.setup.node.ts'],
    dom: ['vitest.setup.dom.ts'],
};

/** 테스트 파일이 도는 프로젝트. `.dom-fast.test.tsx`는 ALWAYS_RUN_PATTERNS라 키를 만들지 않는다. */
export const projectOf = test => (test.endsWith('.tsx') ? 'dom' : 'node');

/**
 * `next-intl/config`는 next-intl 패키지 안에서 import되는 가상 모듈이라 소스 import 그래프에 나타나지
 * 않는다. closure(셋업 closure 포함)의 어느 파일이든 next-intl을 import하면 그 alias 대상(카탈로그 포함)을
 * 키에 넣는다. next-intl을 부르는 것이 저장소 파일뿐이라고 가정한다. node_modules의 다른 패키지가
 * next-intl을 불러오게 되면 이 검사로는 보이지 않는다.
 */
const USES_NEXT_INTL = /['"]next-intl(?:\/[^'"]*)?['"]/;

/** 파일 수에 비례한 샤드 수(1~4). 샤드 하나의 고정 비용(체크아웃·의존성·워커 기동)이 40초 남짓이다. */
export const FILES_PER_SHARD = 400;
export const MAX_SHARDS = 4;

export const shardCount = runCount =>
    runCount === 0
        ? 0
        : Math.min(
              MAX_SHARDS,
              Math.max(1, Math.ceil(runCount / FILES_PER_SHARD))
          );

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));

/** 키 규칙에 관여하는 스크립트 자신의 소스. 바뀌면 모든 키가 바뀐다. */
const toolSource = () =>
    [
        path.join(MODULE_DIR, 'test-verdicts.mjs'),
        path.join(MODULE_DIR, '../lib/moduleClosure.mjs'),
    ]
        .map(file => readFileSync(file, 'utf8'))
        .join('\n');

const listFiles = (root, dir) => {
    try {
        return readdirSync(path.join(root, dir), { withFileTypes: true })
            .filter(entry => entry.isFile())
            .map(entry => `${dir}/${entry.name}`)
            .sort();
    } catch {
        return [];
    }
};

const CODE_PATH = /\.[cm]?[jt]sx?$/;

/** closure에 next-intl을 쓰는 파일이 있으면 `next-intl/config` 대체 모듈의 closure를 함께 돌려준다. */
const withIntlConfig = (root, index, closure) => {
    const intlConfig = TEST_ALIASES['next-intl/config'];
    const usesIntl = closure.files.some(
        rel =>
            CODE_PATH.test(rel) &&
            USES_NEXT_INTL.test(index.read(rel).toString('utf8'))
    );
    return usesIntl && existsSync(path.join(root, intlConfig))
        ? [closure, index.closure(intlConfig)]
        : [closure];
};

/**
 * 프로젝트의 전역 다이제스트. 셋업 closure에 캐시할 수 없는 입력이 있으면 그 프로젝트의 테스트를 캐시하지 않는다.
 */
export function globalDigest(root, index, { nodeVersion, tool, project }) {
    const hash = createHash('sha256');
    hash.update(`schema ${SCHEMA}\nnode ${nodeVersion}\nproject ${project}\n`);
    hash.update(tool);
    const files = new Set([
        ...GLOBAL_INPUT_FILES.filter(file => existsSync(path.join(root, file))),
        ...listFiles(root, '.yarn/patches'),
    ]);
    const reasons = [];
    const unresolved = [];
    for (const start of PROJECT_SETUP_FILES[project]) {
        if (!existsSync(path.join(root, start))) {
            reasons.push(`setup file missing: ${start}`);
            continue;
        }
        for (const closure of withIntlConfig(
            root,
            index,
            index.closure(start)
        )) {
            closure.files.forEach(file => files.add(file));
            reasons.push(...closure.reasons);
            unresolved.push(...closure.unresolved);
        }
    }
    for (const rel of [...files].sort()) {
        hash.update(`\n${rel}\n`);
        hash.update(index.read(rel));
    }
    hash.update(`\nunresolved ${unresolved.sort().join('\n')}`);
    return { digest: hash.digest('hex'), reasons };
}

const snapshotFileOf = testRel =>
    `${path.posix.dirname(testRel)}/__snapshots__/${path.posix.basename(testRel)}.snap`;

/**
 * 테스트 파일마다 키 또는 캐시하지 않는 사유.
 * @returns {Map<string, {key: string} | {reasons: string[]}>}
 */
export function computeKeys(
    root,
    testFiles,
    { nodeVersion, tool = toolSource() }
) {
    const index = createClosureIndex(root);
    const globals = Object.fromEntries(
        Object.keys(PROJECT_SETUP_FILES).map(project => [
            project,
            globalDigest(root, index, { nodeVersion, tool, project }),
        ])
    );
    const result = new Map();
    for (const test of testFiles) {
        const global = globals[projectOf(test)];
        if (global.reasons.length > 0) {
            result.set(test, { reasons: [`global: ${global.reasons[0]}`] });
            continue;
        }
        if (ALWAYS_RUN_PATTERNS.some(pattern => pattern.test(test))) {
            result.set(test, { reasons: ['always-run path'] });
            continue;
        }
        const parts = withIntlConfig(root, index, index.closure(test));
        const reasons = parts.flatMap(part => part.reasons);
        if (reasons.length > 0) {
            result.set(test, { reasons });
            continue;
        }
        const files = [...new Set(parts.flatMap(part => part.files))].sort();
        const unresolved = parts.flatMap(part => part.unresolved).sort();
        const hash = createHash('sha256').update(global.digest);
        const snapshot = snapshotFileOf(test);
        const inputs = existsSync(path.join(root, snapshot))
            ? [...files, snapshot]
            : files;
        for (const rel of inputs) {
            hash.update(`\n${rel}\n`);
            hash.update(index.read(rel));
        }
        hash.update(`\nunresolved ${unresolved.join('\n')}`);
        result.set(test, { key: hash.digest('hex') });
    }
    return result;
}

/** `vitest list --filesOnly --json` 출력에서 저장소 기준 테스트 경로(중복 제거, 정렬). */
export function testFilesFromList(root, list) {
    return [
        ...new Set(
            list.map(entry =>
                path.relative(root, entry.file).split(path.sep).join('/')
            )
        ),
    ].sort();
}

export const emptyManifest = () => ({ schema: SCHEMA, entries: {} });

export function readManifest(file) {
    try {
        const parsed = JSON.parse(readFileSync(file, 'utf8'));
        return parsed?.schema === SCHEMA && parsed.entries
            ? parsed
            : emptyManifest();
    } catch {
        return emptyManifest();
    }
}

/**
 * 돌릴 파일 목록. 캐시를 끄면(`disabled`) 전부 돈다.
 * @returns {{ run: string[], keys: Record<string, string | null>, summary: object }}
 */
export function plan({ testFiles, keys, manifest, disabled }) {
    const keyRecord = Object.fromEntries(
        testFiles.map(file => {
            const verdict = keys.get(file);
            return [file, verdict && 'key' in verdict ? verdict.key : null];
        })
    );
    const isCached = file =>
        !disabled &&
        keyRecord[file] !== null &&
        Object.hasOwn(manifest.entries, keyRecord[file]);
    const run = testFiles.filter(file => !isCached(file));
    return {
        run,
        keys: keyRecord,
        summary: {
            total: testFiles.length,
            cached: testFiles.length - run.length,
            uncacheable: testFiles.filter(file => keyRecord[file] === null)
                .length,
            run: run.length,
            shards: shardCount(run.length),
            disabled,
        },
    };
}

/** 한 파일의 판정. 실패가 하나라도 있으면 fail, 통과가 하나라도 있으면 pass, 나머지(전부 건너뜀)는 skip. */
const verdictOf = (fileStatus, statuses) => {
    if (fileStatus === 'failed' || statuses.includes('failed')) return 'fail';
    return statuses.includes('passed') ? 'pass' : 'skip';
};

/** vitest JSON 보고서 하나에서 파일별 판정: 'pass' | 'fail' | 'skip'(전부 건너뜀 — 기록하지 않는다). */
export function fileVerdicts(root, report) {
    return new Map(
        (report.testResults ?? []).map(result => [
            path.relative(root, result.name).split(path.sep).join('/'),
            verdictOf(
                result.status,
                (result.assertionResults ?? []).map(a => a.status)
            ),
        ])
    );
}

/** 판정을 manifest에 반영한다. 통과는 키를 넣고, 실패는 그 파일의 키를 지운다. */
export function record({ manifest, keys, verdicts, now }) {
    const entries = { ...manifest.entries };
    for (const [file, verdict] of verdicts) {
        const key = keys[file];
        if (!key) continue;
        if (verdict === 'pass') entries[key] = { file, at: now };
        else if (verdict === 'fail') delete entries[key];
    }
    return { schema: SCHEMA, entries };
}

/** 오래 안 쓰인 항목을 버린다. 캐시는 야간 실행마다 새로 만들어지므로 기한은 넉넉히 둔다. */
export const RETENTION_DAYS = 14;

export function prune(manifest, now) {
    const cutoff = Date.parse(now) - RETENTION_DAYS * 24 * 60 * 60 * 1000;
    return {
        schema: SCHEMA,
        entries: Object.fromEntries(
            Object.entries(manifest.entries).filter(
                ([, entry]) => Date.parse(entry.at) >= cutoff
            )
        ),
    };
}

/** `--name value`와 값 없는 `--flag`(true), 그 밖의 위치 인자(`_`). */
export function parseArgs(argv) {
    const takesValue = i =>
        i + 1 < argv.length && !argv[i + 1].startsWith('--');
    const isValueOfFlag = i =>
        i > 0 && argv[i - 1].startsWith('--') && takesValue(i - 1);
    return {
        _: argv.filter((arg, i) => !arg.startsWith('--') && !isValueOfFlag(i)),
        ...Object.fromEntries(
            argv.flatMap((arg, i) =>
                arg.startsWith('--')
                    ? [[arg.slice(2), takesValue(i) ? argv[i + 1] : true]]
                    : []
            )
        ),
    };
}

function main(argv) {
    const args = parseArgs(argv);
    const root = process.cwd();
    const command = args._[0];
    if (command === 'plan') {
        const list = JSON.parse(readFileSync(args.tests, 'utf8'));
        const testFiles = testFilesFromList(root, list);
        const keys = computeKeys(root, testFiles, {
            nodeVersion: process.version,
        });
        const result = plan({
            testFiles,
            keys,
            manifest: readManifest(args.manifest),
            disabled: args.disabled === true,
        });
        mkdirSync(args.out, { recursive: true });
        writeFileSync(path.join(args.out, 'run.txt'), result.run.join('\n'));
        writeFileSync(
            path.join(args.out, 'keys.json'),
            JSON.stringify(result.keys)
        );
        writeFileSync(
            path.join(args.out, 'summary.json'),
            JSON.stringify(result.summary, null, 2)
        );
        console.log(JSON.stringify(result.summary));
        return;
    }
    if (command === 'record') {
        const now = new Date().toISOString();
        const keys = JSON.parse(readFileSync(args.keys, 'utf8'));
        const verdicts = new Map();
        for (const name of listFiles(args.reports, '.').map(f => f.slice(2))) {
            if (!name.endsWith('.json')) continue;
            const report = JSON.parse(
                readFileSync(path.join(args.reports, name), 'utf8')
            );
            for (const [file, verdict] of fileVerdicts(root, report)) {
                // 같은 파일이 여러 보고서에 있으면 실패가 이긴다.
                if (verdicts.get(file) !== 'fail') verdicts.set(file, verdict);
            }
        }
        const base =
            args.fresh === true ? emptyManifest() : readManifest(args.manifest);
        const next = prune(
            record({ manifest: base, keys, verdicts, now }),
            now
        );
        writeFileSync(args.out, JSON.stringify(next));
        const passed = [...verdicts.values()].filter(v => v === 'pass').length;
        console.log(
            JSON.stringify({
                reported: verdicts.size,
                passed,
                entries: Object.keys(next.entries).length,
            })
        );
        return;
    }
    console.error('usage: test-verdicts.mjs plan|record ...');
    process.exit(2);
}

if (
    process.argv[1] &&
    fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
)
    main(process.argv.slice(2));
