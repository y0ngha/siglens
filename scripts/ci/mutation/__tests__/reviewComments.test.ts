import { describe, expect, it } from 'vitest';
import {
    activeSurvivorFiles,
    buildMarker,
    cell,
    commentBody,
    fenceFor,
    MAX_FAILED_TEST_NAME,
    MAX_FAILED_TESTS,
    encodeCheckpoint,
    nextSurvivorFiles,
    parseMarker,
    planCommentActions,
    readReviewState,
    summaryBody,
    SUMMARY_MARKER,
} from '../reviewComments.mjs';

const BOT = 'github-actions[bot]';
const HEAD = 'a'.repeat(40);
const BASE = 'b'.repeat(40);

const survivor = (overrides = {}) => ({
    file: 'src/a.ts',
    line: 3,
    mutatorName: 'EqualityOperator',
    replacement: 'a <= b',
    original: 'a < b',
    fingerprint: 'fp1',
    sameLine: [],
    ...overrides,
});

const existing = (survivorOverrides = {}, comment = {}) => {
    const s = survivor(survivorOverrides);
    return {
        id: 11,
        body: commentBody(s),
        authorLogin: BOT,
        path: s.file,
        ...comment,
    };
};

describe('마커', () => {
    it('만든 마커를 그대로 읽어 낸다', () => {
        const marker = buildMarker({
            fingerprint: 'abc123',
            mutatorName: 'LogicalOperator',
            status: 'survived',
        });
        expect(parseMarker(`본문\n${marker}`)).toEqual({
            fingerprint: 'abc123',
            mutatorName: 'LogicalOperator',
            status: 'survived',
        });
    });

    it('공백과 하이픈이 든 값도 마커 안에서 깨지지 않게 인코딩한다', () => {
        const marker = buildMarker({
            fingerprint: 'a b-c',
            mutatorName: 'X',
            status: 'survived',
        });
        expect(marker).not.toMatch(/fp=a b/);
        expect(parseMarker(marker)?.fingerprint).toBe('a b-c');
    });

    it('소스 문자열에 가짜 마커가 있어도 마지막 마커를 쓴다', () => {
        const fake = buildMarker({
            fingerprint: 'fake',
            mutatorName: 'X',
            status: 'killed',
        });
        const real = buildMarker({
            fingerprint: 'real',
            mutatorName: 'X',
            status: 'survived',
        });
        expect(parseMarker(`${fake}\n${real}`)?.fingerprint).toBe('real');
    });

    it('마커가 없거나 퍼센트 인코딩이 깨졌으면 null이다', () => {
        expect(parseMarker('그냥 코멘트')).toBeNull();
        expect(parseMarker(undefined)).toBeNull();
        expect(
            parseMarker('<!-- mutation-review:v1 fp=%zz mutator=A status=B -->')
        ).toBeNull();
    });

    it('줄 코멘트 본문 끝에 survived 마커가 붙고 줄 번호는 마커에 없다', () => {
        const body = commentBody(survivor({ line: 99 }));
        expect(parseMarker(body)).toMatchObject({
            fingerprint: 'fp1',
            status: 'survived',
        });
        expect(body).not.toMatch(/mutation-review:v1[^>]*99/);
    });
});

describe('commentBody', () => {
    it('원본과 바뀐 코드를 diff 블록으로 보여 주고 disable 힌트를 단다', () => {
        const body = commentBody(survivor({ original: 'a < b\n&& c' }));
        expect(body).toContain('```diff\n- a < b\n- && c\n+ a <= b\n```');
        expect(body).toContain(
            '// Stryker disable next-line EqualityOperator: 결과가 같음'
        );
        expect(body).toContain('비교 연산자 바꾸기 (EqualityOperator)');
    });

    it('같은 줄의 다른 시도가 있으면 접힌 표로 붙이고 표를 깨는 문자는 바꾼다', () => {
        const body = commentBody(
            survivor({
                sameLine: [
                    {
                        replacement: 'a | b',
                        mutatorName: 'LogicalOperator',
                        result: 'killed',
                        caughtBy: ['첫 테스트'],
                    },
                    {
                        replacement: 'x',
                        mutatorName: 'Other',
                        result: 'survived',
                        caughtBy: [],
                    },
                ],
            })
        );
        expect(body).toContain('같은 줄에서 시도한 다른 임시 변경 2개 보기');
        expect(body).toContain('<code>a &#124; b</code>');
        expect(body).toContain('잡힘 (실패한 테스트: 첫 테스트)');
        expect(body).toContain('놓침 (테스트 모두 통과)');
    });

    it('줄표와 가운뎃점을 쓰지 않는다', () => {
        expect(commentBody(survivor())).not.toMatch(/[—·]/u);
    });
});

describe('cell', () => {
    it('HTML 특수문자와 줄바꿈을 표 칸에 맞게 바꾼다', () => {
        expect(cell('a<b>&\n c|d')).toBe('a&lt;b&gt;&amp; c&#124;d');
    });
});

describe('readReviewState / encodeCheckpoint', () => {
    const summary = (body: string, login = BOT) => ({ user: { login }, body });

    it('요약 코멘트의 체크포인트를 읽는다', () => {
        const checkpoint = encodeCheckpoint({
            head: HEAD,
            base: BASE,
            survivorFiles: ['src/a.ts', 'src/한글.tsx'],
        });
        expect(
            readReviewState([summary(`${SUMMARY_MARKER}\n본문\n${checkpoint}`)])
        ).toEqual({
            head: HEAD,
            base: BASE,
            survivorFiles: ['src/a.ts', 'src/한글.tsx'],
        });
    });

    it('신뢰하지 않는 작성자의 요약은 무시한다', () => {
        const checkpoint = encodeCheckpoint({
            head: HEAD,
            base: BASE,
            survivorFiles: [],
        });
        expect(
            readReviewState([
                summary(`${SUMMARY_MARKER}${checkpoint}`, 'mallory'),
            ])
        ).toBeNull();
    });

    it('체크포인트가 없거나 src 밖 파일이 섞였거나 깨졌으면 null이다', () => {
        expect(readReviewState([summary(SUMMARY_MARKER)])).toBeNull();
        const outside = encodeCheckpoint({
            head: HEAD,
            base: BASE,
            survivorFiles: ['package.json'],
        });
        expect(
            readReviewState([summary(`${SUMMARY_MARKER}${outside}`)])
        ).toBeNull();
        const broken = `<!-- mutation-review-checkpoint:v1 head=${HEAD} base=${BASE} files=!!! -->`;
        expect(
            readReviewState([summary(`${SUMMARY_MARKER}${broken}`)])
        ).toBeNull();
    });

    it('sha가 40자리 16진수가 아니면 체크포인트로 보지 않는다', () => {
        const body = `${SUMMARY_MARKER}<!-- mutation-review-checkpoint:v1 head=abc base=${BASE} files=W10 -->`;
        expect(readReviewState([summary(body)])).toBeNull();
    });
});

describe('activeSurvivorFiles', () => {
    it('봇이 단 survived 코멘트의 src 파일만 중복 없이 모은다', () => {
        const comment = (path: string, status: string, login = BOT) => ({
            user: { login },
            path,
            body: buildMarker({
                fingerprint: path + status,
                mutatorName: 'X',
                status,
            }),
        });
        expect(
            activeSurvivorFiles([
                comment('src/a.ts', 'survived'),
                comment('src/a.ts', 'survived'),
                comment('src/b.ts', 'killed'),
                comment('src/c.ts', 'survived', 'mallory'),
                comment('README.md', 'survived'),
            ])
        ).toEqual(['src/a.ts']);
    });
});

describe('planCommentActions', () => {
    it('기존 코멘트가 없으면 생존 변형을 전부 새로 단다', () => {
        const plan = planCommentActions([survivor()], [], []);
        expect(plan.create.map(s => s.fingerprint)).toEqual(['fp1']);
        expect(plan.update).toEqual([]);
    });

    it('같은 지문의 코멘트가 이미 있으면 다시 달지 않고 그대로 둔다', () => {
        const plan = planCommentActions([survivor()], [], [existing()]);
        expect(plan.create).toEqual([]);
        expect(plan.update).toEqual([]);
    });

    it('상한에 밀려 이번 후보에서 빠졌어도 아직 살아 있으면 고치지 않는다', () => {
        const plan = planCommentActions([], [], [existing()], [BOT], {
            survivedFingerprints: ['fp1'],
        });
        expect(plan.update).toEqual([]);
    });

    it('이번에 잡힌 변형의 코멘트는 killed로 고치고 안내 문장을 마커 앞에 넣는다', () => {
        const plan = planCommentActions([], ['fp1'], [existing()]);
        expect(plan.update).toHaveLength(1);
        const [{ id, body }] = plan.update;
        expect(id).toBe(11);
        expect(parseMarker(body)?.status).toBe('killed');
        expect(body).toContain('테스트가 이 임시 변경을 잡아내요');
        expect(body).toContain('```diff');
    });

    it('이번 결과에 없는 변형(코드가 바뀜)은 gone으로 고친다', () => {
        const plan = planCommentActions([], [], [existing()]);
        expect(parseMarker(plan.update[0].body)?.status).toBe('gone');
        expect(plan.update[0].body).toContain('현재 코드와 맞지 않아요');
    });

    it('이미 killed·gone인 코멘트와 신뢰하지 않는 작성자의 코멘트는 건드리지 않는다', () => {
        const done = existing(
            {},
            {
                body: buildMarker({
                    fingerprint: 'fp1',
                    mutatorName: 'X',
                    status: 'killed',
                }),
            }
        );
        const stranger = existing({}, { authorLogin: 'mallory' });
        const plan = planCommentActions([], [], [done, stranger]);
        expect(plan.update).toEqual([]);
        expect(plan.create).toEqual([]);
    });

    it('판정하지 못한 파일(NoCoverage·오류)의 코멘트는 잡힘이 아니면 보류한다', () => {
        const withNoCoverage = planCommentActions([], [], [existing()], [BOT], {
            noCoverageFiles: ['src/a.ts'],
        });
        expect(withNoCoverage.update).toEqual([]);
        const withError = planCommentActions([], [], [existing()], [BOT], {
            errorFiles: ['src/a.ts'],
        });
        expect(withError.update).toEqual([]);
        const killedDespite = planCommentActions(
            [],
            ['fp1'],
            [existing()],
            [BOT],
            {
                noCoverageFiles: ['src/a.ts'],
            }
        );
        expect(killedDespite.update).toHaveLength(1);
    });

    it('증분 실행에서 이번에 검사하지 않은 파일의 코멘트는 건드리지 않는다', () => {
        const options = { checkedFiles: ['src/other.ts'] };
        const plan = planCommentActions([], [], [existing()], [BOT], options);
        expect(plan.update).toEqual([]);
    });

    it('더는 대상이 아닌 파일(obsolete)의 코멘트는 검사 범위 밖이어도 gone으로 고친다', () => {
        const plan = planCommentActions([], [], [existing()], [BOT], {
            checkedFiles: ['src/other.ts'],
            obsoleteFiles: ['src/a.ts'],
        });
        expect(plan.update).toHaveLength(1);
    });
});

describe('summaryBody', () => {
    const counts = {
        files: 2,
        total: 10,
        killed: 6,
        timeout: 1,
        survived: 2,
        noCoverage: 1,
        errors: 0,
        ignoredByRule: 1,
        ignoredByExcluded: 2,
        ignoredStatic: 0,
        ignoredOther: 0,
        survivedLines: 2,
        commentCap: 14,
    };

    it('잡은 개수는 killed와 timeout의 합이고 요약 마커로 시작한다', () => {
        const body = summaryBody({
            counts,
            extras: { durationSec: 42 },
            survivors: [survivor(), survivor()],
        });
        expect(body.startsWith(SUMMARY_MARKER)).toBe(true);
        expect(body).toContain('| 테스트가 잡은 임시 변경 | 7 |');
        expect(body).toContain('| 테스트가 놓친 임시 변경 | 2 |');
        expect(body).toContain('| 검사에서 제외한 임시 변경 | 3 |');
        expect(body).toContain(
            '어떤 테스트도 실행하지 않는 줄의 임시 변경 | 1 |'
        );
        expect(body).toContain('검사한 파일 2개, 걸린 시간 42초');
    });

    it('생존 변형이 없으면 그렇다고 말한다', () => {
        const body = summaryBody({
            counts: { ...counts, survived: 0 },
            extras: { durationSec: 1 },
            survivors: [],
        });
        expect(body).toContain('테스트가 놓친 임시 변경이 없어요.');
    });

    it('줄당 하나와 PR 상한 때문에 덜 남긴 사정을 밝힌다', () => {
        const body = summaryBody({
            counts: {
                ...counts,
                survived: 20,
                survivedLines: 15,
                commentCap: 7,
            },
            extras: { durationSec: 1 },
            survivors: Array.from({ length: 7 }, () => survivor()),
        });
        expect(body).toContain('놓친 임시 변경 20개 중 7개');
        expect(body).toContain('한 줄에는 하나만 남겨요.');
        expect(body).toContain('한 PR에는 최대 7개까지만 남겨요.');
    });

    it('테스트가 없는 변경을 접힌 목록으로 알린다', () => {
        const body = summaryBody({
            counts,
            extras: { durationSec: 1, untestedFiles: ['src/x.ts'] },
            noCoverageLines: [{ file: 'src/y.ts', lines: [3, 9] }],
            survivors: [],
        });
        expect(body).toContain('테스트로 확인하지 못한 변경 2건 보기');
        expect(body).toContain(
            '`src/x.ts`: 이 검사에 쓸 수 있는 테스트가 없어요.'
        );
        expect(body).toContain('`src/y.ts` 3, 9번 줄');
    });

    it('오류 실행은 사유를 적고 개수 표와 테스트 없는 변경 목록을 내지 않는다', () => {
        const body = summaryBody({
            counts: null,
            extras: {
                durationSec: 5,
                error: 'stryker exit 1',
                untestedFiles: ['src/x.ts'],
            },
        });
        expect(body).toContain('검사 중 오류가 나 결과를 얻지 못했어요');
        expect(body).toContain('stryker exit 1');
        expect(body).not.toContain('| 결과 | 개수 |');
        expect(body).not.toContain('테스트로 확인하지 못한 변경');
        expect(body).toContain('걸린 시간 5초');
    });

    describe('초기 테스트 실행이 실패했을 때', () => {
        const failed = (failedTests: string[]) =>
            summaryBody({
                survivors: [],
                counts: null,
                extras: {
                    error: 'stryker exit 1',
                    failedTests,
                    durationSec: 4,
                },
            });

        it('실패한 테스트 이름을 코드 블록으로 보여 준다', () => {
            const body = failed(['a > b', 'c > d']);
            expect(body).toContain(
                [
                    '임시 변경을 시험하기 전에 아래 테스트가 실패해 결과를 얻지 못했어요. 실패한 이유는 Actions 로그에서 확인해 주세요. (stryker exit 1)',
                    '',
                    '```text',
                    'a > b',
                    'c > d',
                    '```',
                    '',
                    '걸린 시간 4초',
                ].join('\n')
            );
            expect(body).not.toContain('검사 중 오류가 나');
        });

        it('목록이 비어 있으면 일반 오류 문장을 쓴다', () => {
            const body = failed([]);
            expect(body).toContain('검사 중 오류가 나 결과를 얻지 못했어요.');
            expect(body).not.toContain('```');
        });

        it('상한까지는 모두 적고 넘으면 나머지 개수만 알린다', () => {
            const names = Array.from(
                { length: MAX_FAILED_TESTS + 2 },
                (_, i) => `t${i}!`
            );
            const atLimit = failed(names.slice(0, MAX_FAILED_TESTS));
            expect(atLimit).toContain(`t${MAX_FAILED_TESTS - 1}!`);
            expect(atLimit).not.toContain('이 밖에');
            const over = failed(names);
            expect(over).toContain(`t${MAX_FAILED_TESTS - 1}!`);
            expect(over).not.toContain(`t${MAX_FAILED_TESTS}!`);
            expect(over).toContain('이 밖에 실패한 테스트가 2개 더 있어요.');
        });

        it('긴 이름은 자르고 상한 길이의 이름은 그대로 둔다', () => {
            const exact = '가'.repeat(MAX_FAILED_TEST_NAME);
            const lines = failed([exact, `${exact}나`]).split('\n');
            expect(lines).toContain(exact);
            expect(lines).toContain(
                `${'가'.repeat(MAX_FAILED_TEST_NAME - 1)}…`
            );
        });

        it('이름 속 줄바꿈과 백틱이 코드 블록을 끊지 못한다', () => {
            const lines = failed(['a\n```\n@user <b>']).split('\n');
            expect(lines).toContain('````text');
            expect(lines).toContain('a ``` @user <b>');
            expect(lines).toContain('````');
        });

        it('줄표와 가운뎃점을 쓰지 않는다', () => {
            expect(
                failed(Array.from({ length: MAX_FAILED_TESTS + 1 }, () => 'x'))
            ).not.toMatch(/[—·]/u);
        });
    });

    it('파일 수 상한으로 건너뛴 실행은 개수와 상한을 밝힌다', () => {
        const body = summaryBody({
            counts: null,
            extras: {
                durationSec: 2,
                skippedReason: 'too-many-files',
                fileLimit: { total: 41, limit: 30 },
            },
        });
        expect(body).toContain(
            '검사할 파일이 41개로 최대 30개를 넘어 건너뛰었어요.'
        );
    });

    it('대상이 없으면 이유를, 증분 실행이면 다른 문장을 쓴다', () => {
        const full = summaryBody({
            counts: null,
            extras: { durationSec: 1, skippedReason: 'no-targets' },
        });
        expect(full).toContain(
            '이 검사에 쓸 수 있는 테스트가 있는 `.ts`, `.tsx` 변경이 없어 검사하지 않았어요.'
        );
        const incremental = summaryBody({
            counts: null,
            extras: { durationSec: 1, skippedReason: 'no-targets' },
            scope: { mode: 'incremental' },
        });
        expect(incremental).toContain(
            '이번 푸시에서 다시 검사할 변형이 없어요.'
        );
        expect(incremental).toContain('검사 범위: 후속 변경과 미해결 변형');
    });

    it('줄표와 가운뎃점을 쓰지 않는다', () => {
        const body = summaryBody({
            counts,
            extras: { durationSec: 1, untestedFiles: ['src/x.ts'] },
            survivors: [survivor()],
            noCoverageLines: [{ file: 'src/y.ts', lines: [1] }],
        });
        expect(body).not.toMatch(/[—·]/u);
    });
});

describe('nextSurvivorFiles', () => {
    it('이번에 검사한 파일은 이번 결과로 갈아 끼우고 나머지는 이전 목록을 유지한다', () => {
        expect(
            nextSurvivorFiles(['src/a.ts', 'src/b.ts', 'src/c.ts'], {
                checkedFiles: ['src/a.ts', 'src/b.ts'],
                survivedFiles: ['src/b.ts', 'src/d.ts'],
            })
        ).toEqual(['src/c.ts', 'src/b.ts', 'src/d.ts']);
    });

    it('판정하지 못한 파일은 검사했어도 이전 목록에 남긴다', () => {
        expect(
            nextSurvivorFiles(['src/a.ts'], {
                checkedFiles: ['src/a.ts'],
                survivedFiles: [],
                errorFiles: ['src/a.ts'],
            })
        ).toEqual(['src/a.ts']);
    });

    it('더는 대상이 아닌 파일은 뺀다', () => {
        expect(
            nextSurvivorFiles(['src/a.ts', 'src/b.ts'], {
                checkedFiles: [],
                survivedFiles: [],
                scope: { obsoleteFiles: ['src/a.ts'] },
            })
        ).toEqual(['src/b.ts']);
    });
});

describe('fenceFor', () => {
    it('내용의 가장 긴 백틱 묶음보다 긴 펜스를 쓴다(최소 3개)', () => {
        expect(fenceFor('a + b')).toBe('```');
        expect(fenceFor('const s = `x`;', 'md("```")')).toBe('````');
    });

    it('commentBody의 diff 블록이 내용 속 ``` 때문에 끊기지 않는다', () => {
        const body = commentBody(survivor({ original: 'const s = "```";' }));
        expect(body).toContain('````diff');
    });
});
