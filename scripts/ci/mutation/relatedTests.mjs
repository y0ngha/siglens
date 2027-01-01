/**
 * 대상 파일마다 "이 파일을 불러오는 테스트"를 고른다.
 *
 * import 해석과 closure 계산은 `scripts/lib/moduleClosure.mjs`를 그대로 쓴다(vitest 모듈 캐시 키와 판정 캐시가
 * 쓰는 것과 같은 규칙이라 해석기를 따로 두지 않는다). 테스트마다 closure를 계산해 뒤집으면 "대상 파일을
 * closure에 담은 테스트"가 된다.
 *
 * 공용 모듈(`cn.ts` 같은 것)은 수천 개 테스트의 closure에 들어 있다. 그걸 전부 돌리면 Stryker 초기 실행
 * 하나가 한 시간을 넘기므로, 대상마다 대상에서 import 거리가 가까운 테스트부터 `MAX_TESTS_PER_TARGET`개만
 * 쓴다. 가까운 테스트일수록 그 파일의 동작을 직접 검증하는 것이어서, 먼 테스트가 변형을 잡는 일은 드물다.
 *
 * 저장소 가드(`isRepositoryGuard`)는 `createRelatedTestFinder`에서만 뺀다. 상한을 적용하기 전에 빼야 가드가 자리를
 * 차지해 실제 테스트를 밀어내지 않는다. 범위 판단(reviewScope.mjs)과 실행 계획(targets.mjs의 `planMutationRun`)은
 * 가드를 따로 거르지 않고, 이미 가드가 빠진 이 결과를 넘겨받는다.
 */
import path from 'node:path';
import { createClosureIndex } from '../../lib/moduleClosure.mjs';
import { isRepositoryGuard } from './targets.mjs';

export const MAX_TESTS_PER_TARGET = 30;

/** 테스트 파일 이름(확장자·`.test`·레인 접미사 제외)이 대상 파일 이름과 같은가. */
export const siblingOf = (target, test) => {
    const stem = file =>
        path.posix
            .basename(file)
            .replace(/\.(?:[cm]?[jt]sx?)$/, '')
            .replace(/\.(?:test|spec)$/, '')
            .replace(/\.(?:dom-fast|db)$/, '');
    return stem(target) === stem(test);
};

/**
 * `vitest list --filesOnly --json` 출력을 저장소 루트 기준 경로와 프로젝트 이름으로 바꾼다.
 * 같은 파일이 여러 프로젝트에 나오면 첫 항목만 쓴다.
 */
export function parseVitestList(json, root) {
    const prefix = root.endsWith('/') ? root : `${root}/`;
    const entries = JSON.parse(json).map(({ file, projectName }) => ({
        file: file.startsWith(prefix) ? file.slice(prefix.length) : file,
        project: projectName,
    }));
    const seen = new Set();
    return entries.filter(({ file }) => !seen.has(file) && seen.add(file));
}

/** 시작점에서 역방향(importer 쪽)으로 퍼지며 각 파일에 처음 닿는 거리를 잰다. */
function reverseDistances(importersOf, start) {
    const distances = new Map([[start, 0]]);
    let frontier = [start];
    for (let depth = 1; frontier.length > 0; depth += 1) {
        const next = [
            ...new Set(frontier.flatMap(file => importersOf.get(file) ?? [])),
        ].filter(file => !distances.has(file));
        next.forEach(file => distances.set(file, depth));
        frontier = next;
    }
    return distances;
}

/**
 * 저장소 가드를 뺀 테스트 파일의 closure를 만들어 뒤집은 조회기를 돌려준다.
 * `index`를 넘기면 같은 실행에서 파일 내용·스캔을 공유한다.
 */
export function createRelatedTestFinder({
    root,
    testFiles,
    index = createClosureIndex(root),
    limit = MAX_TESTS_PER_TARGET,
}) {
    const testsByFile = new Map();
    for (const test of testFiles.filter(file => !isRepositoryGuard(file))) {
        for (const file of index.closure(test).files) {
            if (!testsByFile.has(file)) testsByFile.set(file, new Set());
            testsByFile.get(file).add(test);
        }
    }
    // 거리 계산용 역방향 간선: closure에 든 모든 파일의 직접 import를 뒤집는다.
    const importersOf = new Map();
    for (const file of testsByFile.keys()) {
        for (const dep of index.scan(file).deps) {
            importersOf.set(dep, [...(importersOf.get(dep) ?? []), file]);
        }
    }

    return function findRelatedTests(target) {
        const all = [...(testsByFile.get(target) ?? [])].filter(
            test => test !== target
        );
        if (all.length <= limit)
            return { tests: all.sort(), total: all.length };
        const distances = reverseDistances(importersOf, target);
        // 대상의 짝 테스트(`__tests__/<이름>.test.*`처럼 이름이 같은 테스트)가 변이를 가장 잘 잡는다. 상한에
        // 밀려 빠지면 잡을 변이가 "살아남음"으로 잘못 보고되므로 거리보다 먼저 둔다.
        const isSibling = test => Number(siblingOf(target, test));
        const ranked = all.sort(
            (a, b) =>
                isSibling(b) - isSibling(a) ||
                (distances.get(a) ?? Infinity) -
                    (distances.get(b) ?? Infinity) ||
                Number(a > b) - Number(a < b)
        );
        return { tests: ranked.slice(0, limit).sort(), total: all.length };
    };
}
