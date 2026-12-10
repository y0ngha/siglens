import { buildChatQualityReport } from '../lib/buildChatQualityReport';
import type { QualityToolCall, QualityWindowData } from '../model';
import { renderChatQualitySection } from '../templates/operator-mail/renderChatQualitySection';
import { okTool, turnRows } from './fixtures';

const NOW = new Date('2026-12-14T00:05:00Z');

const emptyTool = (name: string): QualityToolCall => ({
    name,
    outcome: 'empty',
    substitute: false,
});
const errorTool = (name: string): QualityToolCall => ({
    name,
    outcome: 'error',
    substitute: false,
});

const week = (
    rows: QualityWindowData['rows'],
    extra: Partial<QualityWindowData> = {}
): QualityWindowData => ({ rows, truncated: false, dislikes: 0, ...extra });

const SECRET_QUESTION =
    '내 계좌 987-654-321 잔고로 씨발 틀렸어 hong@example.com';
const SECRET_ANSWER = '민감한 답변 본문입니다 민감한 답변 본문입니다';

function render(overrides: { truncated?: boolean } = {}) {
    const current = week(
        [
            ...turnRows({
                ref: 'guest-key-secret',
                question: SECRET_QUESTION,
                answer: SECRET_ANSWER,
                tools: [errorTool('get_quote'), emptyTool('get_news')],
                usage: { ms: 8000 },
            }),
            ...turnRows({
                ref: 'guest-key-abc',
                question: '삼성전자 전망',
                tools: [okTool('get_quote')],
            }),
            ...turnRows({
                ref: 'guest-key-def',
                question: 'q',
                status: 'error',
                usage: { error: 'turn_limit' },
            }),
        ],
        { dislikes: 5, truncated: overrides.truncated ?? false }
    );
    const previous = week(
        turnRows({ ref: 'old', question: '전망', usage: { ms: 2000 } }),
        { dislikes: 2 }
    );
    return renderChatQualitySection(
        buildChatQualityReport({ now: NOW, current, previous, random: () => 0 })
    );
}

describe('renderChatQualitySection', () => {
    it('지표 줄마다 지난주 값과 변화량을 싣는다', () => {
        const { text } = render();

        expect(text).toContain('질문 수: 3건 (지난주 1건, +2)');
        expect(text).toContain(
            '도구 오류율(호출 3회 중 1회): 33.3% (지난주 해당 없음)'
        );
        expect(text).toContain(
            '도구별 빈 결과: 합계 1건 (지난주 0건, +1) / 이번 주 get_news 1'
        );
        expect(text).toContain('한도에 막힌 답변: 1건 (지난주 0건, +1)');
        expect(text).toContain('응답 시간 p90: 8.0초 (지난주 2.0초, +6.0초)');
        expect(text).toContain('👎: 5건 (지난주 2건, +3)');
    });

    it('가장 나쁜 대화는 신호 이름과 도구 이름만 싣고 횟수는 싣지 않는다', () => {
        const { text, html } = render();

        expect(text).toContain('[가장 나쁜 대화 3건]');
        expect(text).toContain(
            '1. 도구 오류, 빈 결과(get_news), 욕설 신호, 불만 신호'
        );
        expect(text).not.toMatch(/\d+턴|점수|오류 \d+건|빈 결과 \d+건/);
        expect(html).not.toMatch(/\d+턴|점수/);
    });

    it('비회원 대화만 다룬다고 밝힌다', () => {
        const { text, html } = render();

        expect(text).toContain('비회원 대화만 다룹니다');
        expect(html).toContain('비회원 대화만 다룹니다');
        expect(text).not.toContain('회원과 비회원 합산');
    });

    it('대화 원문, 이메일, 대화 식별자를 text와 html 어디에도 싣지 않는다', () => {
        const { text, html, subject } = render();

        [
            '987-654-321',
            'hong@example.com',
            '계좌',
            '민감한 답변',
            'guest-key-secret',
            'guest-key-abc',
            'guest-key-def',
        ].forEach(secret => {
            expect(text).not.toContain(secret);
            expect(html).not.toContain(secret);
            expect(subject).not.toContain(secret);
        });
    });

    it('짧은 답 수를 싣고 숫자 근거 점검은 싣지 않는다', () => {
        const { text } = render();

        expect(text).toMatch(/표본 \d+개 답 중 너무 짧은 답 \d+개/);
        expect(text).not.toContain('숫자 근거 점검');
    });

    it('제목은 KST 날짜를 쓴다', () => {
        expect(render().subject).toBe('[SIGLENS] 주간 대화 품질 2026-12-14');
    });

    it('행 상한에 닿았으면 안내를 붙인다', () => {
        expect(render({ truncated: true }).text).toContain('행 수 상한');
        expect(render().text).not.toContain('행 수 상한');
    });

    it('html은 같은 줄을 이스케이프해서 싣는다', () => {
        const { html } = render();

        expect(html).toContain('<li>질문 수: 3건 (지난주 1건, +2)</li>');
        expect(html).not.toContain('<script');
    });

    it('이번 주 대화가 하나도 없으면 한 줄만 싣는다', () => {
        const { text, html } = renderChatQualitySection(
            buildChatQualityReport({
                now: NOW,
                current: week([]),
                previous: week([]),
                random: () => 0,
            })
        );

        expect(text).toContain('이번 주 비회원 대화가 없어요');
        expect(html).toContain('이번 주 비회원 대화가 없어요');
        expect(text).not.toContain('도구 오류율');
        expect(text).not.toContain('가장 나쁜 대화');
        expect(text).toContain('비회원 대화만 다룹니다');
    });

    it('대화는 있고 신호가 없으면 비었다고 적는다', () => {
        const { text } = renderChatQualitySection(
            buildChatQualityReport({
                now: NOW,
                current: week(turnRows({ ref: 'ok', question: '전망' })),
                previous: week([]),
                random: () => 0,
            })
        );

        expect(text).toContain('신호가 잡힌 대화가 없습니다.');
        expect(text).toContain('도구 오류율(호출 0회 중 0회): 해당 없음');
    });
});
