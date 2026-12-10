/**
 * 이번 실행이 어느 파일을 다시 검사할지 정한다.
 *
 * 첫 실행이나 판단할 수 없는 경우에는 PR 전체 변경 줄을 본다(full). 이전 실행의 체크포인트(head, base)가
 * 있고 그 head가 이번 head의 조상이면, 이전 head 이후 바뀐 파일, 관련 테스트가 바뀐 대상, 이전에 생존
 * 변형이 남은 파일만 다시 본다(incremental). 증분이 틀리면 놓치는 쪽이라, 의심스러우면 전체로 돌아간다.
 */
import { extractSpecifiers } from '../../lib/moduleClosure.mjs';
import { isMutationTarget, TEST_FILE } from './targets.mjs';

/** 테스트의 import가 달라졌는가. 달라졌으면 어떤 대상과 이어지는지 알 수 없어 전체로 돌아간다. */
export function importsChanged(before, after) {
    const oldImports = extractSpecifiers(before);
    const newImports = extractSpecifiers(after);
    return (
        oldImports.length !== newImports.length ||
        oldImports.some((specifier, i) => specifier !== newImports[i])
    );
}

/**
 * @param {{
 *   targets: string[],
 *   changedFiles: string[],
 *   relatedTestsByTarget: Map<string, string[]>,
 *   affectedTests?: string[],
 *   survivorFiles: string[],
 *   incremental: boolean,
 * }} input
 *   targets: 이번 PR의 변경 대상 전체(base와 head의 diff 기준).
 *   changedFiles: 이전 head 이후 바뀐 파일(증분일 때만).
 *   relatedTestsByTarget: 대상별 관련 테스트.
 *   affectedTests: 바뀐 파일의 영향을 받는 테스트. 없으면 바뀐 테스트 파일만 본다.
 *   survivorFiles: 이전 실행에서 생존 변형이 남은 파일.
 */
export function selectReviewScope({
    targets,
    changedFiles,
    relatedTestsByTarget,
    affectedTests,
    survivorFiles,
    incremental,
}) {
    const full = {
        mode: 'full',
        files: targets,
        obsoleteFiles: survivorFiles.filter(file => !targets.includes(file)),
    };
    if (!incremental) return full;
    const mustRunFull = changedFiles.some(
        file =>
            !file.startsWith('src/') ||
            (!isMutationTarget(file) && !TEST_FILE.test(file)) ||
            (isMutationTarget(file) && !targets.includes(file))
    );
    if (mustRunFull) return full;
    const changed = new Set(changedFiles);
    const affected = new Set(
        affectedTests ?? changedFiles.filter(file => TEST_FILE.test(file))
    );
    const survivors = new Set(survivorFiles);
    return {
        mode: 'incremental',
        files: targets.filter(
            target =>
                changed.has(target) ||
                survivors.has(target) ||
                relatedTestsByTarget
                    .get(target)
                    ?.some(test => affected.has(test))
        ),
        obsoleteFiles: survivorFiles.filter(
            file => !targets.includes(file) && changed.has(file)
        ),
    };
}

/** 문서만 바뀐 푸시는 코드 판정과 무관하다. */
const isDocFile = file => file.startsWith('docs/') || file.endsWith('.md');

/**
 * git과 파일 시스템에서 증분 판단에 필요한 입력을 모아 범위를 정한다. 어느 단계든 실패하면 전체로 돌아간다.
 *
 * @param deps.runGit  `(args) => string`
 * @param deps.readFile  `(rel) => string` 현재 작업 트리의 파일 내용
 * @param deps.exists  `(rel) => boolean`
 * @param deps.relatedTests  `(target) => string[]`
 */
export function resolveScope({
    targets,
    head,
    state,
    deps: { runGit, readFile, exists, relatedTests },
}) {
    const survivorFiles = state?.survivorFiles ?? [];
    const fullScope = () =>
        selectReviewScope({
            targets,
            changedFiles: [],
            relatedTestsByTarget: new Map(),
            survivorFiles,
            incremental: false,
        });
    const previous = state?.previous;
    if (!previous) return fullScope();
    try {
        const changedFiles = runGit([
            'diff',
            '--name-only',
            '--no-renames',
            previous,
            head,
        ])
            .split('\n')
            .filter(file => file && !isDocFile(file));
        const changedTests = changedFiles.filter(file => TEST_FILE.test(file));
        if (changedTests.some(file => !exists(file))) return fullScope();
        const added = new Set(
            runGit([
                'diff',
                '--name-only',
                '--no-renames',
                '--diff-filter=A',
                previous,
                head,
            ]).split('\n')
        );
        const importsMoved = changedTests
            .filter(file => !added.has(file))
            .some(file =>
                importsChanged(
                    runGit(['show', `${previous}:${file}`]),
                    readFile(file)
                )
            );
        if (importsMoved) return fullScope();
        const relatedTestsByTarget = new Map(
            targets.map(target => [target, relatedTests(target)])
        );
        const changedTargets = changedFiles.filter(isMutationTarget);
        const affectedTests = [
            ...changedTests,
            ...changedTargets.flatMap(file => relatedTests(file)),
        ];
        return selectReviewScope({
            targets,
            changedFiles,
            relatedTestsByTarget,
            affectedTests,
            survivorFiles,
            incremental: true,
        });
    } catch {
        return fullScope();
    }
}
