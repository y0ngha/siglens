/**
 * 뮤테이션 리뷰 코멘트의 형식과 갱신 계획. GitHub I/O는 publish.mjs가 맡고, 여기는 순수 함수만 둔다.
 *
 * 봇 코멘트에는 사람이 안 보는 HTML 마커를 붙인다.
 *  - 줄 코멘트: `<!-- mutation-review:v1 fp=… mutator=… status=… -->` (지문은 줄 번호와 무관, selectSurvivors.mjs)
 *  - 요약 코멘트: `<!-- mutation-review-summary -->`와, 다음 실행이 이어받을 체크포인트
 *    (`<!-- mutation-review-checkpoint:v1 head=… base=… files=… -->`).
 * 원본 소스 문자열이 가짜 마커를 담을 수 있어 항상 **마지막** 마커를 쓰고, 작성자는 신뢰 목록으로 거른다.
 */
import { MUTATOR_LABELS } from './mutators.mjs';

export const SUMMARY_MARKER = '<!-- mutation-review-summary -->';
export const TRUSTED_AUTHORS = ['github-actions[bot]'];

const CHECKPOINT_RE =
    /<!-- mutation-review-checkpoint:v1 head=([0-9a-f]{40}) base=([0-9a-f]{40}) files=([A-Za-z0-9_-]+) -->/g;
const MARKER_RE =
    /<!-- mutation-review:v1 fp=(\S+) mutator=(\S+) status=(\S+) -->/g;

/** 마커 필드는 공백으로 나뉘는 HTML 주석 안에 있으므로 공백·꺾쇠·하이픈은 퍼센트 인코딩한다. */
const enc = s =>
    s.replace(
        /[%\s<>-]/g,
        c => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`
    );

export const buildMarker = ({ fingerprint, mutatorName, status }) =>
    `<!-- mutation-review:v1 fp=${enc(fingerprint)} mutator=${enc(mutatorName)} status=${enc(status)} -->`;

const lastMarkerMatch = body =>
    [...(body ?? '').matchAll(MARKER_RE)].pop() ?? null;

export function parseMarker(body) {
    const match = lastMarkerMatch(body);
    if (!match) return null;
    try {
        return {
            fingerprint: decodeURIComponent(match[1]),
            mutatorName: decodeURIComponent(match[2]),
            status: decodeURIComponent(match[3]),
        };
    } catch {
        return null;
    }
}

const isSourceFile = file =>
    typeof file === 'string' &&
    file.startsWith('src/') &&
    /\.tsx?$/u.test(file);

/** 요약 코멘트에서 이전 실행의 체크포인트(head, base, 생존 변형이 있던 파일)를 읽는다. 없거나 깨졌으면 `null`. */
export function readReviewState(comments, trustedAuthors = TRUSTED_AUTHORS) {
    const summary = comments.find(
        comment =>
            trustedAuthors.includes(comment.user?.login) &&
            comment.body?.includes(SUMMARY_MARKER)
    );
    const marker = [...(summary?.body ?? '').matchAll(CHECKPOINT_RE)].pop();
    if (!marker) return null;
    try {
        const survivorFiles = JSON.parse(
            Buffer.from(marker[3], 'base64url').toString('utf8')
        );
        if (!Array.isArray(survivorFiles) || !survivorFiles.every(isSourceFile))
            return null;
        return { head: marker[1], base: marker[2], survivorFiles };
    } catch {
        return null;
    }
}

export const encodeCheckpoint = ({ head, base, survivorFiles }) =>
    `<!-- mutation-review-checkpoint:v1 head=${head} base=${base} files=${Buffer.from(JSON.stringify(survivorFiles)).toString('base64url')} -->`;

/** 아직 "survived"로 열려 있는 줄 코멘트가 달린 파일. */
export const activeSurvivorFiles = (
    comments,
    trustedAuthors = TRUSTED_AUTHORS
) => [
    ...new Set(
        comments
            .filter(
                comment =>
                    trustedAuthors.includes(comment.user?.login) &&
                    parseMarker(comment.body)?.status === 'survived'
            )
            .map(comment => comment.path)
            .filter(isSourceFile)
    ),
];

/** 여러 줄 코드나 백틱이 섞여도 깨지지 않게 인라인 코드 대신 diff 블록으로 보여 준다. */
const diffLines = (sign, code) =>
    String(code)
        .split('\n')
        .map(line => `${sign} ${line}`);

const mutatorLabel = name =>
    MUTATOR_LABELS[name] ? `${MUTATOR_LABELS[name]} (${name})` : name;

/** 표 칸 안에서는 줄바꿈과 `|`가 표를 깨므로 HTML로 바꾼다. */
export const cell = text =>
    String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\|/g, '&#124;')
        .replace(/\s*\n\s*/g, ' ');

function attemptResult({ result, caughtBy }) {
    switch (result) {
        case 'killed':
            return caughtBy.length > 0
                ? `잡힘 (실패한 테스트: ${cell(caughtBy[0])})`
                : '잡힘';
        case 'timeout':
            return '잡힘 (테스트가 끝나지 않음)';
        case 'survived':
            return '놓침 (테스트 모두 통과)';
        case 'noCoverage':
            return '놓침 (이 줄을 실행하는 테스트 없음)';
        default:
            return '판정하지 못함 (실행 오류)';
    }
}

const sameLineDetails = (sameLine = []) =>
    sameLine.length === 0
        ? []
        : [
              '<details>',
              `<summary>같은 줄에서 시도한 다른 임시 변경 ${sameLine.length}개 보기</summary>`,
              '',
              '| 바꾼 코드 | 바꾼 방식 | 결과 |',
              '| --- | --- | --- |',
              ...sameLine.map(
                  a =>
                      `| <code>${cell(a.replacement)}</code> | ${cell(MUTATOR_LABELS[a.mutatorName] ?? a.mutatorName)} | ${attemptResult(a)} |`
              ),
              '',
              '</details>',
              '',
          ];

/** 내용 안의 가장 긴 백틱 묶음보다 긴 코드 펜스(내용에 ``` 가 있어도 블록이 끊기지 않게). */
export const fenceFor = (...texts) =>
    '`'.repeat(
        Math.max(
            3,
            ...texts.flatMap(t =>
                (String(t).match(/`+/g) ?? []).map(run => run.length + 1)
            )
        )
    );

export const commentBody = s =>
    [
        '**테스트가 확인하지 못한 동작**',
        '',
        '이 줄을 아래처럼 임시로 바꿔 봤는데, 이 줄과 관련된 테스트가 모두 통과했어요. 실제 코드는 바뀌지 않았어요.',
        '',
        `${fenceFor(s.original, s.replacement)}diff`,
        ...diffLines('-', s.original),
        ...diffLines('+', s.replacement),
        fenceFor(s.original, s.replacement),
        '',
        '- 꼭 지켜야 하는 동작이면 이 임시 변경에서 실패하는 테스트를 추가해 주세요.',
        '- 필요 없는 코드라면 정리해 주세요.',
        '- 바꿔도 실제 결과가 같다면 그대로 두세요.',
        '',
        `> 다시 보지 않으려면 그 줄 위에 \`// Stryker disable next-line ${s.mutatorName}: 결과가 같음\`을 추가하세요.`,
        '',
        ...sameLineDetails(s.sameLine),
        `<sub>바꾼 방식: ${mutatorLabel(s.mutatorName)}</sub>`,
        '',
        buildMarker({ ...s, status: 'survived' }),
    ].join('\n');

/**
 * 기존 줄 코멘트를 이번 결과에 맞춰 고치고 새로 달 코멘트를 정한다.
 *
 * - 이번에도 살아 있으면 그대로 둔다. `survivedFingerprints`는 상한을 적용하기 전 전체 생존 변형이라, 상한에
 *   밀려 새 코멘트를 못 단 변형도 살아 있는 것으로 본다.
 * - 이번에 잡혔으면 "killed", 코드가 바뀌어 더는 없으면 "gone"으로 자기 코멘트를 고친다.
 * - 이번에 검사하지 않은 파일(증분 실행에서 범위 밖, NoCoverage·오류로 판정 못 한 파일)의 코멘트는 건드리지 않는다.
 *   같은 파일의 다른 변형도 함께 보류되는 단순화다. 변형별 판정이 필요해지면 지문 단위로 좁힌다.
 *
 * @template {{ fingerprint: string }} S
 * @param {S[]} survivors
 * @param {string[]} killedFingerprints
 * @param {{ id: number, body: string, authorLogin: string, path: string }[]} existing
 * @param {string[]} [trustedAuthors]
 * @param {{
 *   survivedFingerprints?: string[],
 *   noCoverageFiles?: string[],
 *   errorFiles?: string[],
 *   checkedFiles?: string[],
 *   obsoleteFiles?: string[],
 * }} [options]
 */
export function planCommentActions(
    survivors,
    killedFingerprints,
    existing,
    trustedAuthors = TRUSTED_AUTHORS,
    {
        survivedFingerprints = [],
        noCoverageFiles = [],
        errorFiles = [],
        checkedFiles,
        obsoleteFiles = [],
    } = {}
) {
    const trusted = new Set(trustedAuthors);
    const killed = new Set(killedFingerprints);
    const alive = new Set([
        ...survivors.map(s => s.fingerprint),
        ...survivedFingerprints,
    ]);
    const uncertain = new Set([...noCoverageFiles, ...errorFiles]);
    const checked = checkedFiles && new Set(checkedFiles);
    const obsolete = new Set(obsoleteFiles);
    const mine = existing.flatMap(comment => {
        const marker = trusted.has(comment.authorLogin)
            ? parseMarker(comment.body)
            : null;
        return marker?.status === 'survived' ? [{ comment, marker }] : [];
    });
    const update = mine.flatMap(({ comment, marker }) => {
        const killedNow = killed.has(marker.fingerprint);
        const untouched =
            alive.has(marker.fingerprint) ||
            (!killedNow && uncertain.has(comment.path)) ||
            (checked &&
                !checked.has(comment.path) &&
                !obsolete.has(comment.path));
        if (untouched) return [];
        const last = lastMarkerMatch(comment.body);
        const note = killedNow
            ? '> 이후 커밋에서는 테스트가 이 임시 변경을 잡아내요.'
            : '> 코드가 바뀌어 이 코멘트는 현재 코드와 맞지 않아요.';
        const body =
            comment.body.slice(0, last.index) +
            `\n${note}\n${buildMarker({ ...marker, status: killedNow ? 'killed' : 'gone' })}` +
            comment.body.slice(last.index + last[0].length);
        return [{ id: comment.id, body }];
    });
    const known = new Set(mine.map(({ marker }) => marker.fingerprint));
    return { create: survivors.filter(s => !known.has(s.fingerprint)), update };
}

const SKIP_MESSAGES = {
    'no-targets':
        '이 검사에 쓸 수 있는 테스트가 있는 `.ts`, `.tsx` 변경이 없어 검사하지 않았어요.',
};

function survivedSentence(counts, shown) {
    if (shown >= counts.survived)
        return `놓친 임시 변경 ${shown}개를 해당 줄에 코멘트로 남겼어요.`;
    return [
        `놓친 임시 변경 ${counts.survived}개 중 ${shown}개를 해당 줄에 코멘트로 남겼어요.`,
        counts.survivedLines < counts.survived && '한 줄에는 하나만 남겨요.',
        shown < counts.survivedLines &&
            `한 PR에는 최대 ${counts.commentCap}개까지만 남겨요.`,
    ]
        .filter(Boolean)
        .join(' ');
}

function untestedBlock(untestedFiles = [], noCoverageLines = []) {
    const n = untestedFiles.length + noCoverageLines.length;
    if (n === 0) return [];
    return [
        '',
        '<details>',
        `<summary>테스트로 확인하지 못한 변경 ${n}건 보기</summary>`,
        '',
        ...untestedFiles.map(
            file => `- \`${file}\`: 이 검사에 쓸 수 있는 테스트가 없어요.`
        ),
        ...noCoverageLines.map(
            ({ file, lines }) =>
                `- \`${file}\` ${lines.join(', ')}번 줄: 어떤 테스트도 이 줄을 실행하지 않아요.`
        ),
        '',
        '</details>',
    ];
}

/** 요약에 적는 실패 테스트의 최대 개수. 넘으면 나머지는 개수만 적는다. 테스트에서도 쓰려고 export한다. */
export const MAX_FAILED_TESTS = 10;

/**
 * 요약에 적는 테스트 이름 하나의 최대 글자 수(말줄임표 포함). 긴 이름이 코멘트를 채우지 않게 한다.
 * 테스트에서도 쓰려고 export한다.
 */
export const MAX_FAILED_TEST_NAME = 200;

/** 이름을 한 줄로 펴고 길면 자른다. 코드 블록 안에 넣으므로 Markdown 문법은 그대로 글자로 보인다. */
function failedTestName(name) {
    const chars = [...String(name).replace(/\s+/gu, ' ').trim()];
    return chars.length > MAX_FAILED_TEST_NAME
        ? `${chars.slice(0, MAX_FAILED_TEST_NAME - 1).join('')}…`
        : chars.join('');
}

/**
 * 초기 테스트 실행이 실패했을 때의 안내. Stryker는 첫 실패에서 멈추게 돌므로(vitest `bail`) 목록이 실패한 테스트
 * 전부라고 말하지 않는다.
 */
function failedTestLines(failedTests, error) {
    const names = failedTests.slice(0, MAX_FAILED_TESTS).map(failedTestName);
    const rest = failedTests.length - names.length;
    const fence = fenceFor(...names);
    return [
        `임시 변경을 시험하기 전에 아래 테스트가 실패해 결과를 얻지 못했어요. 실패한 이유는 Actions 로그에서 확인해 주세요. (${error})`,
        '',
        `${fence}text`,
        ...names,
        fence,
        ...(rest > 0
            ? ['', `이 밖에 실패한 테스트가 ${rest}개 더 있어요.`]
            : []),
    ];
}

function resultLines({ counts, extras, survivors = [], scope }) {
    if (extras.error && extras.failedTests?.length > 0)
        return failedTestLines(extras.failedTests, extras.error);
    if (extras.error)
        return [
            `검사 중 오류가 나 결과를 얻지 못했어요. Actions 로그를 확인해 주세요. (${extras.error})`,
        ];
    if (extras.skippedReason === 'too-many-files') {
        const { total, limit } = extras.fileLimit;
        return [
            `검사할 파일이 ${total}개로 최대 ${limit}개를 넘어 건너뛰었어요.`,
        ];
    }
    if (extras.skippedReason === 'no-targets' && scope?.mode === 'incremental')
        return ['이번 푸시에서 다시 검사할 변형이 없어요.'];
    if (extras.skippedReason)
        return [
            SKIP_MESSAGES[extras.skippedReason] ??
                `이번에는 검사하지 않았어요. (${extras.skippedReason})`,
        ];
    if (!counts) return [];
    const excluded =
        counts.ignoredByRule +
        counts.ignoredByExcluded +
        counts.ignoredStatic +
        counts.ignoredOther;
    return [
        '이번 실행에서 선택한 PR 변경 줄을 임시로 조금씩 바꿔 보고, 관련 테스트가 그 차이를 잡아내는지 확인했어요. 실제 코드는 바꾸지 않았고, 이 결과는 PR을 막지 않아요.',
        '',
        '| 결과 | 개수 |',
        '| --- | --- |',
        `| 테스트가 잡은 임시 변경 | ${counts.killed + counts.timeout} |`,
        `| 테스트가 놓친 임시 변경 | ${counts.survived} |`,
        ...(counts.noCoverage > 0
            ? [
                  `| 어떤 테스트도 실행하지 않는 줄의 임시 변경 | ${counts.noCoverage} |`,
              ]
            : []),
        ...(counts.errors > 0
            ? [`| 실행 오류로 판정하지 못한 임시 변경 | ${counts.errors} |`]
            : []),
        `| 검사에서 제외한 임시 변경 | ${excluded} |`,
        '',
        counts.survived > 0
            ? survivedSentence(counts, survivors.length)
            : '테스트가 놓친 임시 변경이 없어요.',
    ];
}

export function summaryBody(payload) {
    const { counts, extras, noCoverageLines = [], scope = null } = payload;
    const ran = counts && !extras.error && !extras.skippedReason;
    return [
        SUMMARY_MARKER,
        '### 테스트 검증 리뷰',
        '',
        ...(scope
            ? [
                  scope.mode === 'incremental'
                      ? '검사 범위: 후속 변경과 미해결 변형'
                      : '검사 범위: PR 전체 변경 줄',
                  '',
              ]
            : []),
        ...resultLines(payload),
        ...(extras.error
            ? []
            : untestedBlock(extras.untestedFiles, noCoverageLines)),
        '',
        ran
            ? `검사한 파일 ${counts.files}개, 걸린 시간 ${extras.durationSec}초`
            : `걸린 시간 ${extras.durationSec}초`,
    ].join('\n');
}

/**
 * 다음 실행에 넘길 "생존 변형이 남은 파일" 목록. 이번에 검사한 파일은 이번 결과로 갈아 끼우되,
 * 판정하지 못한 파일과 이번 범위 밖 파일은 이전 목록을 유지하고, 더는 대상이 아닌 파일은 뺀다.
 */
export function nextSurvivorFiles(previousFiles, payload) {
    const checked = new Set(payload.checkedFiles ?? []);
    const uncertain = new Set([
        ...(payload.noCoverageLines?.map(({ file }) => file) ?? []),
        ...(payload.errorFiles ?? []),
    ]);
    const obsolete = new Set(payload.scope?.obsoleteFiles ?? []);
    return [
        ...new Set([
            ...previousFiles.filter(
                file =>
                    (!checked.has(file) || uncertain.has(file)) &&
                    !obsolete.has(file)
            ),
            ...(payload.survivedFiles ??
                payload.survivors?.map(({ file }) => file) ??
                []),
        ]),
    ];
}
