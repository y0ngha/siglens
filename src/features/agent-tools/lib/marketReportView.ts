import type {
    CalendarRow,
    KrInvestorFlowRow,
    KrCloseSnapshot,
    KrPreopenSnapshot,
    QuoteRow,
    SnapshotActiveIssue,
    SnapshotNextSession,
    UsCloseSnapshot,
    UsPreopenSnapshot,
} from '@/entities/market-article/model';
import { articleIndexLabel } from '@/shared/config/marketArticle';

/**
 * `get_market_report`가 돌려줄 시장 글의 압축 보기. 저장된 표 스냅샷(`market_articles.data`, 수십 KB)에서 모델이 시황 질문에
 * 답하는 데 필요한 숫자만 골라 담는다. 숫자는 글이 쓴 값 그대로다 — 코드가 새로 재는 것은 금리의 전일 대비 bp 하나뿐이고,
 * 그것도 스냅샷에 저장된 두 값의 차이다.
 *
 * 순수 함수라 서버 전용 모듈을 끌어오지 않는다(실행기가 로더를 부르고 이 모듈이 모양만 만든다). 옛 행에는 없는 선택 필드가
 * 많아서(`activeIssues`·`futures`·`investorFlows`·`premarketMovers`) 없는 값은 **키 자체를 싣지 않는다** — 모델이 빈 배열을
 * "그 항목이 0건"으로 읽지 않게 한다.
 */

export type ReportSnapshot =
    | UsCloseSnapshot
    | UsPreopenSnapshot
    | KrCloseSnapshot
    | KrPreopenSnapshot;

/** 화면 표의 시세 한 줄. `asOf`는 선물·프리마켓처럼 체결 시각이 의미 있는 표에만 싣는다. */
interface ReportQuoteRow {
    name: string;
    price: number;
    changePct: number;
    vsPrevSameTimePct?: number;
    asOf?: string;
}

interface ReportEconomicRow {
    event: string;
    impact: string;
    actual: number | null;
    estimate: number | null;
    previous: number | null;
    unit: string | null;
}

interface ReportEarningsRow {
    symbol: string;
    name: string;
    timing: string | null;
    epsEstimated: number | null;
}

interface ReportSchedule {
    date: string;
    economic: ReportEconomicRow[];
    earnings?: ReportEarningsRow[];
}

interface ReportIssueRef {
    title: string;
    slug: string;
    url: string;
}

/** 이슈 슬러그의 사이트 주소. 실행기가 `SITE_URL`과 `marketIssuePath`로 만들어 넘긴다(이 모듈은 순수하게 둔다). */
type IssueUrlOf = (slug: string) => string;

/** 표 한 곳에 싣는 최대 줄 수. 도구 결과 상한(6,000자) 안에 글 하나가 들어가게 하는 값이다. */
const REPORT_ECONOMIC_LIMIT = 6;
const REPORT_EARNINGS_LIMIT = 8;
const REPORT_SECTOR_EDGE = 3;
const REPORT_PREMARKET_LIMIT = 5;
const REPORT_DIGEST_EVENT_LIMIT = 4;
const REPORT_DIGEST_TEXT_CHARS = 160;

function clip(text: string, max: number): string {
    const chars = [...text];
    return chars.length <= max ? text : `${chars.slice(0, max - 1).join('')}…`;
}

/** 지수는 글의 제목·본문과 같은 이름(`articleIndexLabel`)으로 싣는다. 스냅샷의 `nameKo`는 대시보드 이름이다. */
function toQuoteRows(
    rows: readonly QuoteRow[] | undefined,
    withAsOf = false
): ReportQuoteRow[] {
    return (rows ?? []).map(row => ({
        name: articleIndexLabel(row.symbol, row.nameKo),
        price: row.price,
        changePct: row.changePct,
        ...(row.vsPrevSameTimePct === undefined
            ? {}
            : { vsPrevSameTimePct: row.vsPrevSameTimePct }),
        ...(withAsOf && row.asOf !== null ? { asOf: row.asOf } : {}),
    }));
}

function toEconomicRows(rows: readonly CalendarRow[]): ReportEconomicRow[] {
    return rows.slice(0, REPORT_ECONOMIC_LIMIT).map(row => ({
        event: row.nameKo,
        impact: row.impact,
        actual: row.actual,
        estimate: row.estimate,
        previous: row.previous,
        unit: row.unit,
    }));
}

/** 다음 세션(또는 오늘) 일정. 실적은 미국 글에만 있고, 한국 글은 지표만이다. */
function toSchedule(
    session: SnapshotNextSession | { date: string; economic: CalendarRow[] }
): ReportSchedule {
    const earnings = 'earnings' in session ? session.earnings : undefined;
    return {
        date: session.date,
        economic: toEconomicRows(session.economic),
        ...(earnings === undefined || earnings.length === 0
            ? {}
            : {
                  earnings: earnings
                      .slice(0, REPORT_EARNINGS_LIMIT)
                      .map(row => ({
                          symbol: row.symbol,
                          name: row.nameKo,
                          timing: row.timing,
                          epsEstimated: row.epsEstimated,
                      })),
              }),
    };
}

/**
 * 섹터를 등락률로 줄 세워 앞뒤 몇 줄만 싣는다(표 전체는 글에 있다). 섹터가 여섯 곳보다 적으면 양쪽이 겹치지 않게 절반씩만
 * 싣는다 — 가장 강한 섹터가 "부진한 섹터"에도 오르면 모델이 둘을 같은 말로 읽는다.
 */
function toSectorEdges(rows: readonly QuoteRow[]): {
    leaders: ReportQuoteRow[];
    laggards: ReportQuoteRow[];
} | null {
    if (rows.length === 0) return null;
    const edge = Math.max(
        1,
        Math.min(REPORT_SECTOR_EDGE, Math.floor(rows.length / 2))
    );
    const sorted = rows.toSorted((a, b) => b.changePct - a.changePct);
    return {
        leaders: toQuoteRows(sorted.slice(0, edge)),
        laggards:
            rows.length < 2 ? [] : toQuoteRows(sorted.slice(-edge).reverse()),
    };
}

function toRates(data: UsCloseSnapshot): Record<string, unknown> | null {
    const { treasury } = data;
    if (treasury === null) return null;
    const bp = (now: number | null, prev: number | null): number | null =>
        now === null || prev === null ? null : Math.round((now - prev) * 100);
    return {
        asOf: treasury.asOf,
        year2: treasury.year2,
        year2ChangeBp: bp(treasury.year2, treasury.prevYear2),
        year10: treasury.year10,
        year10ChangeBp: bp(treasury.year10, treasury.prevYear10),
    };
}

function toInvestorFlows(
    rows: readonly KrInvestorFlowRow[] | undefined
): Record<string, unknown>[] | undefined {
    if (rows === undefined || rows.length === 0) return undefined;
    return rows.map(row => ({
        market: row.market,
        sessionDate: row.sessionDate,
        foreignNet: row.foreignNet,
        institutionNet: row.institutionNet,
        individualNet: row.individualNet,
        unit: '억원',
    }));
}

function toDigest(
    digest:
        | {
              currentDriverKo: string;
              keyEventsKo: readonly string[];
          }
        | null
        | undefined
): Record<string, unknown> | undefined {
    if (digest === null || digest === undefined) return undefined;
    return {
        currentDriver: clip(digest.currentDriverKo, REPORT_DIGEST_TEXT_CHARS),
        keyEvents: digest.keyEventsKo
            .slice(0, REPORT_DIGEST_EVENT_LIMIT)
            .map(event => clip(event, REPORT_DIGEST_TEXT_CHARS)),
    };
}

function toIssueRefs(
    issues: readonly SnapshotActiveIssue[] | undefined,
    issueUrl: IssueUrlOf
): ReportIssueRef[] | undefined {
    if (issues === undefined || issues.length === 0) return undefined;
    return issues.map(issue => ({
        title: issue.title,
        slug: issue.slug,
        url: issueUrl(issue.slug),
    }));
}

/** `undefined` 값을 가진 키를 없앤다 — 저장 JSON처럼 "없음 = 키 없음"으로 맞춘다. */
function defined(fields: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(
        Object.entries(fields).filter(([, value]) => value !== undefined)
    );
}

/**
 * 스냅샷의 종류(`market`·`kind`)마다 모델에 줄 표를 고른다. 판별은 스냅샷 자신의 `market`·`kind`로 하고, 어느 종류든
 * 못 모은 항목 이름(`missing`)을 함께 돌려준다.
 */
export function buildReportTables(
    data: ReportSnapshot,
    issueUrl: IssueUrlOf
): {
    tables: Record<string, unknown>;
    missing: string[];
} {
    const missing = [...(data.missing ?? [])];
    if (data.market === 'us' && data.kind === 'close') {
        const activeIssues =
            'activeIssues' in data
                ? toIssueRefs(data.activeIssues, issueUrl)
                : undefined;
        const digest = toDigest(data.newsDigest);
        return {
            missing,
            tables: defined({
                indices: toQuoteRows(data.indices),
                assets: toQuoteRows(data.assets),
                rates: toRates(data) ?? undefined,
                sectors: toSectorEdges(data.sectors) ?? undefined,
                released:
                    data.releasedToday.length === 0
                        ? undefined
                        : toEconomicRows(data.releasedToday),
                schedule: toSchedule(data.nextSession),
                newsDigest: digest,
                activeIssues,
            }),
        };
    }
    if (data.market === 'us') {
        return {
            missing,
            tables: defined({
                futures: toQuoteRows(data.futures, true),
                premarketMovers:
                    data.premarketMovers === undefined ||
                    data.premarketMovers.length === 0
                        ? undefined
                        : toQuoteRows(
                              data.premarketMovers.slice(
                                  0,
                                  REPORT_PREMARKET_LIMIT
                              ),
                              true
                          ),
                previousClose: data.previousClose
                    ? {
                          sessionDate: data.previousClose.sessionDate,
                          title: data.previousClose.title,
                      }
                    : undefined,
                schedule: toSchedule(data.today),
                activeIssues: toIssueRefs(data.activeIssues, issueUrl),
            }),
        };
    }
    if (data.kind === 'close') {
        return {
            missing,
            tables: defined({
                indices: toQuoteRows(data.indices),
                fx: toQuoteRows(data.fx),
                futures:
                    data.futures === undefined
                        ? undefined
                        : toQuoteRows(data.futures, true),
                investorFlows: toInvestorFlows(data.investorFlows),
                sectors: toSectorEdges(data.sectors) ?? undefined,
                usOvernight: toUsOvernight(data.usOvernight),
                released:
                    data.releasedToday.length === 0
                        ? undefined
                        : toEconomicRows(data.releasedToday),
                schedule: toSchedule(data.nextSession),
                newsDigest: toDigest(data.newsDigest),
                activeIssues: toIssueRefs(data.activeIssues, issueUrl),
            }),
        };
    }
    return {
        missing,
        tables: defined({
            fx: toQuoteRows(data.fx),
            futures:
                data.futures === undefined
                    ? undefined
                    : toQuoteRows(data.futures, true),
            investorFlows: toInvestorFlows(data.investorFlows),
            usOvernight: toUsOvernight(data.usOvernight),
            previousClose: data.previousClose
                ? {
                      sessionDate: data.previousClose.sessionDate,
                      title: data.previousClose.title,
                  }
                : undefined,
            schedule: toSchedule(data.today),
            activeIssues: toIssueRefs(data.activeIssues, issueUrl),
        }),
    };
}

function toUsOvernight(
    overnight:
        | { sessionDate: string; title: string; rows: QuoteRow[] }
        | null
        | undefined
): Record<string, unknown> | undefined {
    if (overnight === null || overnight === undefined) return undefined;
    return {
        sessionDate: overnight.sessionDate,
        title: overnight.title,
        rows: toQuoteRows(overnight.rows),
    };
}

type Tables = Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 표 안의 목록 하나를 앞에서 `max`건으로 줄인다. 그 표나 목록이 없으면 그대로 둔다. */
function shortenList(tables: Tables, key: string, field: string, max: number) {
    const table = tables[key];
    if (!isRecord(table)) return tables;
    const list = table[field];
    if (!Array.isArray(list) || list.length <= max) return tables;
    return { ...tables, [key]: { ...table, [field]: list.slice(0, max) } };
}

function shortenReleased(tables: Tables, max: number): Tables {
    const released = tables.released;
    if (!Array.isArray(released) || released.length <= max) return tables;
    return { ...tables, released: released.slice(0, max) };
}

/**
 * 줄이는 단계: 앞 단계일수록 모델에게 덜 중요한 목록의 뒷부분이다. 각 단계는 표를 새로 만들어 돌려주고 원본을 바꾸지 않는다.
 */
const SHORTEN_STEPS: readonly ((tables: Tables) => Tables)[] = [
    tables => shortenList(tables, 'newsDigest', 'keyEvents', 2),
    tables => shortenList(tables, 'schedule', 'earnings', 4),
    tables =>
        shortenReleased(shortenList(tables, 'schedule', 'economic', 3), 3),
    tables => shortenList(tables, 'newsDigest', 'keyEvents', 0),
];

/** 줄이기 단계가 건드리는 목록의 위치. `shortened`에 이 이름으로 실려 "목록이 일부만 있다"를 알린다. */
const SHORTENABLE_LISTS: readonly {
    name: string;
    read: (t: Tables) => number | undefined;
}[] = [
    {
        name: 'newsDigest.keyEvents',
        read: t =>
            listLength(
                isRecord(t.newsDigest) ? t.newsDigest.keyEvents : undefined
            ),
    },
    {
        name: 'schedule.earnings',
        read: t =>
            listLength(isRecord(t.schedule) ? t.schedule.earnings : undefined),
    },
    {
        name: 'schedule.economic',
        read: t =>
            listLength(isRecord(t.schedule) ? t.schedule.economic : undefined),
    },
    { name: 'released', read: t => listLength(t.released) },
];

function listLength(value: unknown): number | undefined {
    return Array.isArray(value) ? value.length : undefined;
}

/** 원본보다 짧아진 목록의 이름. 표째 빠져 `current`에 없는 목록은 `omitted` 쪽이 알리므로 넣지 않는다. */
function shortenedLists(original: Tables, current: Tables): string[] {
    return SHORTENABLE_LISTS.flatMap(({ name, read }) => {
        const before = read(original);
        const after = read(current);
        // Stryker disable next-line ConditionalExpression,LogicalOperator: 결과가 같음 — `undefined < n`은 항상 거짓이라 `after < before` 하나로 같은 판정이 난다(앞의 두 검사는 `number | undefined`를 비교하려고 타입을 좁히는 것이다)
        return before !== undefined && after !== undefined && after < before
            ? [name]
            : [];
    });
}

/** 줄여도 넘으면 표를 통째로 빼는 순서. 가장 먼저 빠지는 것이 모델이 가장 덜 필요로 하는 표다. */
const DROP_ORDER: readonly string[] = [
    'newsDigest',
    'released',
    'schedule',
    'usOvernight',
    'premarketMovers',
    'previousClose',
    'assets',
    'fx',
    'sectors',
];

/**
 * 결과 상한(6,000자)을 넘지 않게 표를 줄인다. `fits`가 참일 때까지 목록을 짧게 하고, 그래도 넘으면 표를 통째로 뺀다. 요약·
 * 제목·주소는 이 함수가 건드리지 않는다. 뺀 표 이름(`omitted`)과 앞부분만 남긴 목록 이름(`shortened`)을 돌려줘 호출자가
 * "없다"·"이게 전부다"가 아니라 "뺐다"·"일부만 싣는다"고 알리게 한다. `fits`도 같은 두 값을 받아 그 안내 문구의 길이까지
 * 상한에 셈할 수 있다.
 *
 * `DROP_ORDER`에 없는 표(`indices`·`rates`·`futures`·`investorFlows`·`activeIssues`)는 빼지 않는다. 시황 질문의 핵심이라서다.
 * 이 표들은 만드는 단계의 줄 수 상한(지수·선물·수급은 스냅샷이 정한 소수의 시장, 활성 이슈는 화면이 정한 개수)으로 이미
 * 한정되고, 가장 길어진 스냅샷에 가장 긴 요약을 붙여도 상한 안에 들어오는지는 테스트가 고정한다.
 */
export function fitTablesToBudget(
    tables: Tables,
    fits: (
        candidate: Tables,
        omitted: readonly string[],
        shortened: readonly string[]
    ) => boolean
): { tables: Tables; omitted: string[]; shortened: string[] } {
    if (fits(tables, [], [])) return { tables, omitted: [], shortened: [] };
    let current = tables;
    for (const step of SHORTEN_STEPS) {
        current = step(current);
        const shortened = shortenedLists(tables, current);
        if (fits(current, [], shortened))
            return { tables: current, omitted: [], shortened };
    }
    const omitted: string[] = [];
    for (const key of DROP_ORDER) {
        if (!(key in current)) continue;
        const { [key]: _dropped, ...rest } = current;
        current = rest;
        omitted.push(key);
        if (fits(current, omitted, shortenedLists(tables, current))) break;
    }
    return {
        tables: current,
        omitted,
        shortened: shortenedLists(tables, current),
    };
}
