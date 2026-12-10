import { KST_OFFSET_HOURS, MS_PER_HOUR } from '@/shared/config/time';
import { escapeHtml } from '@/shared/lib/escapeHtml';
import type {
    ChatQualityReport,
    QualityStats,
    WorstConversation,
} from '../../model';

export interface RenderedChatQualitySection {
    /** 이 구역만 단독으로 보낼 때(그 주 피드백이 0건) 쓰는 제목. */
    readonly subject: string;
    readonly text: string;
    readonly html: string;
}

const MS_PER_SECOND_LABEL = 1000;

const NO_CONVERSATIONS_LINE = '이번 주 비회원 대화가 없어요';

function kstDate(at: Date): string {
    return new Date(at.getTime() + KST_OFFSET_HOURS * MS_PER_HOUR)
        .toISOString()
        .slice(0, 10);
}

const signed = (value: number): string =>
    value > 0 ? `+${value}` : `${value}`;

const percent = (ratio: number): string => `${(ratio * 100).toFixed(1)}%`;

const rate = (part: number, whole: number): number | null =>
    whole === 0 ? null : part / whole;

function countLine(label: string, cur: number, prev: number): string {
    return `${label}: ${cur}건 (지난주 ${prev}건, ${signed(cur - prev)})`;
}

function rateLine(
    label: string,
    cur: number | null,
    prev: number | null
): string {
    if (cur === null)
        return `${label}: 해당 없음 (지난주 ${prev === null ? '해당 없음' : percent(prev)})`;
    if (prev === null) return `${label}: ${percent(cur)} (지난주 해당 없음)`;
    const delta = (cur - prev) * 100;
    const sign = delta > 0 ? '+' : '';
    return `${label}: ${percent(cur)} (지난주 ${percent(prev)}, ${sign}${delta.toFixed(1)}%p)`;
}

function secondsLine(
    label: string,
    cur: number | null,
    prev: number | null
): string {
    const fmt = (ms: number | null): string =>
        ms === null
            ? '해당 없음'
            : `${(ms / MS_PER_SECOND_LABEL).toFixed(1)}초`;
    if (cur === null || prev === null)
        return `${label}: ${fmt(cur)} (지난주 ${fmt(prev)})`;
    const delta = (cur - prev) / MS_PER_SECOND_LABEL;
    const sign = delta > 0 ? '+' : '';
    return `${label}: ${fmt(cur)} (지난주 ${fmt(prev)}, ${sign}${delta.toFixed(1)}초)`;
}

function emptyToolsLine(cur: QualityStats, prev: QualityStats): string {
    const byTool =
        cur.emptyByTool.length === 0
            ? '없음'
            : cur.emptyByTool.map(t => `${t.name} ${t.count}`).join(', ');
    return `도구별 빈 결과: 합계 ${cur.emptyTotal}건 (지난주 ${prev.emptyTotal}건, ${signed(cur.emptyTotal - prev.emptyTotal)}) / 이번 주 ${byTool}`;
}

/** 지표 줄들. text와 html이 같은 줄을 쓴다. */
function metricLines(report: ChatQualityReport): string[] {
    const { current: c, previous: p } = report;
    return [
        countLine('질문 수', c.turns, p.turns),
        countLine('대화 수', c.conversations, p.conversations),
        rateLine(
            `도구 오류율(호출 ${c.toolCalls}회 중 ${c.toolErrors}회)`,
            rate(c.toolErrors, c.toolCalls),
            rate(p.toolErrors, p.toolCalls)
        ),
        emptyToolsLine(c, p),
        countLine(
            '대체 분석(종합 분석 대신 기술적 분석)',
            c.substituteCount,
            p.substituteCount
        ),
        countLine('한도에 막힌 답변', c.quotaBlocked, p.quotaBlocked),
        secondsLine('응답 시간 p90', c.p90Ms, p.p90Ms),
        countLine('같은 질문 반복', c.repeatedQuestions, p.repeatedQuestions),
        countLine('욕설 신호', c.profanityTurns, p.profanityTurns),
        countLine('불만 신호', c.complaintTurns, p.complaintTurns),
        countLine('👎', c.dislikes, p.dislikes),
    ];
}

function sampleLines(report: ChatQualityReport): string[] {
    const s = report.sample;
    if (s.sampled === 0) return ['표본: 이번 주 점검할 답이 없습니다.'];
    return [`표본 ${s.sampled}개 답 중 너무 짧은 답 ${s.thinAnswers}개`];
}

/**
 * 대화 요약 한 줄. 질문·답변 원문은 쓰지 않고 신호 이름과 도구 이름(시스템 값)만 쓴다 — 운영자 메일이라도
 * 이용자가 적은 글을 옮기지 않고, 대화 하나를 가려낼 수 있는 정확한 횟수도 싣지 않는다.
 */
function summarizeWorst(item: WorstConversation): string {
    const s = item.signals;
    return [
        s.failedAnswers > 0 ? '답변 실패' : '',
        s.quota > 0 ? '한도에 막힘' : '',
        s.toolErrors > 0 ? '도구 오류' : '',
        s.emptyTotal > 0 ? `빈 결과(${s.emptyTools.join(', ')})` : '',
        s.substitutes > 0 ? '대체 분석' : '',
        s.repeats > 0 ? '같은 질문 반복' : '',
        s.profanity > 0 ? '욕설 신호' : '',
        s.complaints > 0 ? '불만 신호' : '',
    ]
        .filter(part => part !== '')
        .join(', ');
}

function worstLines(report: ChatQualityReport): string[] {
    return report.worst.map(
        (item, index) => `${index + 1}. ${summarizeWorst(item)}`
    );
}

function notes(report: ChatQualityReport): string[] {
    const truncated =
        report.current.truncated || report.previous.truncated
            ? ['행 수 상한에 닿아 일부 대화가 집계에서 빠졌습니다.']
            : [];
    return [
        ...truncated,
        '이 구역은 비회원 대화만 다룹니다. 회원 대화는 읽지 않습니다.',
        '숫자와 신호 이름만 싣고 대화 원문은 싣지 않습니다.',
    ];
}

/**
 * 주간 대화 품질 구역(운영자 메일 한국어 고정). 비회원 대화만 다룬다. 대화 원문, 이용자 식별자, 대화 식별자는 싣지 않는다 —
 * 지표 줄, 표본 점검 결과, 가장 나쁜 대화 3건의 신호 이름뿐이다. 이번 주 대화가 하나도 없으면 한 줄만 싣는다.
 */
export function renderChatQualitySection(
    report: ChatQualityReport
): RenderedChatQualitySection {
    const heading = `주간 대화 품질 (${kstDate(report.windowStart)} ~ ${kstDate(report.windowEnd)}, 비회원 대화)`;
    const subject = `[SIGLENS] 주간 대화 품질 ${kstDate(report.windowEnd)}`;
    const noteLines = notes(report);

    if (report.current.turns === 0) {
        return {
            subject,
            text: [
                `[${heading}]`,
                `- ${NO_CONVERSATIONS_LINE}`,
                '',
                ...noteLines.map(line => `* ${line}`),
            ].join('\n'),
            html:
                `<h3>${escapeHtml(heading)}</h3><p>${NO_CONVERSATIONS_LINE}</p>` +
                `<p>${noteLines.map(escapeHtml).join('<br>')}</p>`,
        };
    }

    const metrics = metricLines(report);
    const sample = sampleLines(report);
    const worst = worstLines(report);

    const text = [
        `[${heading}]`,
        ...metrics.map(line => `- ${line}`),
        '',
        '[표본 점검]',
        ...sample.map(line => `- ${line}`),
        '',
        '[가장 나쁜 대화 3건]',
        ...(worst.length === 0 ? ['- 신호가 잡힌 대화가 없습니다.'] : worst),
        '',
        ...noteLines.map(line => `* ${line}`),
    ].join('\n');

    const list = (lines: readonly string[]): string =>
        `<ul>${lines.map(line => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`;
    const html =
        `<h3>${escapeHtml(heading)}</h3>${list(metrics)}` +
        `<h3>표본 점검</h3>${list(sample)}` +
        `<h3>가장 나쁜 대화 3건</h3>` +
        (worst.length === 0
            ? '<p>신호가 잡힌 대화가 없습니다.</p>'
            : `<ol>${report.worst.map(item => `<li>${escapeHtml(summarizeWorst(item))}</li>`).join('')}</ol>`) +
        `<p>${noteLines.map(escapeHtml).join('<br>')}</p>`;

    return { subject, text, html };
}
