import { marketDailyArticlePath } from '@/entities/market-article/lib/articlePaths';
import { earningsDetail } from '@/entities/market-article/lib/earningsDetail';
import type {
    CalendarRow,
    MarketArticleRecord,
    QuoteRow,
} from '@/entities/market-article/model';
import { formatSymbolLabel } from '@/entities/ticker/lib/ticker';
import { KST_OFFSET_HOURS, MS_PER_HOUR } from '@/shared/config/time';
import { kstDateKey } from '@/shared/lib/etTimeUtils';
import type {
    MailAlertMarketWrapItem,
    MarketWrapMailExpectation,
    MarketWrapMailEarning,
    MarketWrapMailIssue,
    MarketWrapMailRemark,
    MarketWrapMailRow,
    MarketWrapMailScheduleRow,
} from '../model';
import {
    MAIL_ALERT_MARKET_WRAP_MAX_EARNINGS,
    MAIL_ALERT_MARKET_WRAP_MAX_ISSUES,
    MAIL_ALERT_MARKET_WRAP_MAX_REMARKS,
    MAIL_ALERT_MARKET_WRAP_MAX_SCHEDULE,
} from './mailAlertConstants';

/** 표의 지수 줄이 스냅샷 `indices`에서 찾는 심볼(캐럿 없는 표기). */
const INDEX_SYMBOL = {
    spx: 'GSPC',
    nasdaq: 'IXIC',
    dow: 'DJI',
    russell: 'RUT',
    vix: 'VIX',
} as const;

const GOLD_SYMBOL = 'GCUSD';

/** FMP 캘린더의 CFTC 포지션 이벤트(`CFTC S&P 500 Speculative Net Positions` 등). */
const CFTC_EVENT_PATTERN = /^CFTC\b/i;

function quoteRow(
    key: MarketWrapMailRow['key'],
    quote: QuoteRow | undefined
): MarketWrapMailRow[] {
    return quote === undefined
        ? []
        : [{ key, value: quote.price, changePct: quote.changePct }];
}

/** 표 줄: 지수 다섯, 10년물 금리, 금. 스냅샷에 없는 값은 줄을 만들지 않는다(없는 숫자를 채우지 않는다). */
function marketWrapRows(article: MarketArticleRecord): MarketWrapMailRow[] {
    const { indices, assets, treasury } = article.data;
    const index = (symbol: string) =>
        indices.find(row => row.symbol === symbol);
    return [
        ...quoteRow('spx', index(INDEX_SYMBOL.spx)),
        ...quoteRow('nasdaq', index(INDEX_SYMBOL.nasdaq)),
        ...quoteRow('dow', index(INDEX_SYMBOL.dow)),
        ...quoteRow('russell', index(INDEX_SYMBOL.russell)),
        ...quoteRow('vix', index(INDEX_SYMBOL.vix)),
        ...(treasury === null || treasury.year10 === null
            ? []
            : [
                  {
                      key: 'us10y' as const,
                      value: treasury.year10,
                      changePct: null,
                  },
              ]),
        ...quoteRow(
            'gold',
            assets.find(row => row.symbol === GOLD_SYMBOL)
        ),
    ];
}

function kstTime(at: Date): string {
    const shifted = new Date(at.getTime() + KST_OFFSET_HOURS * MS_PER_HOUR);
    return shifted.toISOString().slice(11, 16);
}

/** 중요도가 높은 지표가 먼저 자리를 얻는다. */
function impactRank(impact: string): number {
    return impact === 'High' ? 0 : 1;
}

function scheduleRow(row: CalendarRow): MarketWrapMailScheduleRow | null {
    const at = new Date(row.date);
    if (Number.isNaN(at.getTime())) return null;
    return {
        kstDate: kstDateKey(at),
        timeKst: kstTime(at),
        label: row.nameKo === '' ? row.event : row.nameKo,
    };
}

/**
 * 다음 거래일 지표 일정. 중요도 High를 먼저 담아 상한까지 채우고, 시각 순으로 돌려준다. 시각을 읽을 수 없는
 * 줄은 뺀다. 기업 실적·배당락은 시각이 없어 싣지 않는다.
 */
function marketWrapSchedule(
    article: MarketArticleRecord
): MarketWrapMailScheduleRow[] {
    return (
        article.data.nextSession.economic
            // 투기 순포지션은 주간 보고서 여러 건이 같은 시각에 몰려 상한을 다 차지한다. 메일 일정에서는 뺀다.
            .filter(row => !CFTC_EVENT_PATTERN.test(row.event))
            .toSorted(
                (a, b) =>
                    impactRank(a.impact) - impactRank(b.impact) ||
                    a.date.localeCompare(b.date)
            )
            .flatMap(row => scheduleRow(row) ?? [])
            .slice(0, MAIL_ALERT_MARKET_WRAP_MAX_SCHEDULE)
            .toSorted(
                (a, b) =>
                    a.kstDate.localeCompare(b.kstDate) ||
                    a.timeKst.localeCompare(b.timeKst)
            )
    );
}

/** 글의 요약 문단. 서술이 없거나(`data_only`) 비어 있으면 `null`이고 줄바꿈은 `\n`으로 통일한다. */
function marketWrapSummary(article: MarketArticleRecord): string | null {
    if (article.status !== 'published') return null;
    const summary = article.narrative?.summary ?? article.summary;
    const text = summary?.replace(/\r\n?/g, '\n').trim() ?? '';
    return text === '' ? null : text;
}

/**
 * 다음 FOMC에서 가장 높은 결과 하나. 금리 선물 줄이 있으면 그것을, 없으면 예측시장 줄을 쓴다(정본은 선물). 결과 이름이
 * 연준 결정 모양(`fed`)이 아니면 한 문장으로 말할 수 없어 싣지 않는다. 스냅샷 v1·v2는 시장 기대가 없다.
 */
function marketWrapExpectation(
    article: MarketArticleRecord
): MarketWrapMailExpectation | null {
    const { data } = article;
    if (data.schemaVersion !== 3 || data.expectations === null) return null;
    const fomcRows = data.expectations.rows.filter(
        row => row.meaning.kind === 'fomc'
    );
    const row =
        fomcRows.find(entry => entry.sourceKind === 'futures') ??
        fomcRows.find(entry => entry.sourceKind === 'prediction_market');
    if (row === undefined) return null;
    const top = row.outcomes
        .toSorted((a, b) => b.pct - a.pct)
        .find(outcome => outcome.label.kind === 'fed');
    if (top === undefined || top.label.kind !== 'fed') return null;
    return {
        steps: top.label.steps,
        over: top.label.over,
        pct: top.pct,
        sourceKind: row.sourceKind,
    };
}

/** 글에 박제된 활성 이슈의 앞 두 건. 스냅샷 v1·v2와 이슈 없는 v3 글은 빈 배열이다(라이브로 다시 읽지 않는다). */
function marketWrapIssues(article: MarketArticleRecord): MarketWrapMailIssue[] {
    const { data } = article;
    if (data.schemaVersion !== 3) return [];
    return (data.activeIssues ?? [])
        .slice(0, MAIL_ALERT_MARKET_WRAP_MAX_ISSUES)
        .map(issue => ({ slug: issue.slug, title: issue.title }));
}

/**
 * 앞 세 건의 실적(시가총액 큰 순). 쓸 값이 없는 줄은 뺀다. 스냅샷 v1·v2와 못 모은 글은 빈 배열이다. 종목은 `이름 (코드)`다.
 */
function marketWrapEarnings(
    article: MarketArticleRecord
): MarketWrapMailEarning[] {
    const { data } = article;
    if (data.schemaVersion !== 3) return [];
    return (data.todayEarnings ?? [])
        .flatMap(item => {
            const detail = earningsDetail(item);
            return detail === null
                ? []
                : [
                      {
                          label: formatSymbolLabel(item.symbol, item.nameKo),
                          detail,
                      },
                  ];
        })
        .slice(0, MAIL_ALERT_MARKET_WRAP_MAX_EARNINGS);
}

/** 문장 끝(`.`·`!`·`?` 뒤 공백 또는 끝)까지. 끝이 없으면 전체. */
const FIRST_SENTENCE = /^[\s\S]*?[.!?。](?=\s|$)/;

function firstSentence(text: string): string {
    const trimmed = text.replace(/\s+/g, ' ').trim();
    return FIRST_SENTENCE.exec(trimmed)?.[0] ?? trimmed;
}

/**
 * 인물마다 요약의 첫 문장이 그 인물을 말하는 첫 기사 하나의 첫 문장과 매체. 앞 두 인물만. 메일 줄은 `<매체>: <요약>`으로 인물 아래에
 * 실려 기사 보도처럼 읽힌다. 기사의 요지가 그 인물 이야기가 아니면(이름이 첫 문장에 없으면) 줄을 싣지 않는다.
 */
function marketWrapRemarks(
    article: MarketArticleRecord
): MarketWrapMailRemark[] {
    const { data } = article;
    if (data.schemaVersion !== 3) return [];
    return (data.remarks ?? [])
        .flatMap(remark => {
            const found = remark.items
                .map(item => ({
                    summary: firstSentence(item.summary),
                    outlet: item.outlet,
                }))
                .find(item => item.summary.includes(remark.speaker));
            return found === undefined
                ? []
                : [{ speaker: remark.speaker, ...found }];
        })
        .slice(0, MAIL_ALERT_MARKET_WRAP_MAX_REMARKS);
}

/**
 * 읽을 수 있는 마감 글(`published`·`data_only`) → 아침 요약 메일 항목. 숫자는 글의 표 스냅샷이 유일한 출처이고
 * 서술은 요약만 가져온다. 서술이 없는 글은 표만 싣는다.
 */
export function buildMarketWrapMailItem(
    article: MarketArticleRecord
): MailAlertMarketWrapItem {
    return {
        kind: 'market_wrap',
        market: 'us',
        sessionDate: article.sessionDate,
        title: article.title,
        summary: marketWrapSummary(article),
        rows: marketWrapRows(article),
        nextSession: marketWrapSchedule(article),
        expectation: marketWrapExpectation(article),
        issues: marketWrapIssues(article),
        earnings: marketWrapEarnings(article),
        remarks: marketWrapRemarks(article),
        url: marketDailyArticlePath(article.sessionDate),
    };
}
