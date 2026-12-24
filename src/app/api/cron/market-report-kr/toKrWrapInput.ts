import type {
    MarketWrapArticle,
    MarketWrapInput,
    MarketWrapPreopenInput,
    MarketWrapRow,
    MarketWrapUsOvernight,
} from '@y0ngha/siglens-core';
import { isPreviousCloseFutures } from '@/entities/market-article/lib/futuresFreshness';
import type {
    KrCloseSnapshot,
    KrInvestorFlowRow,
    KrPreopenSnapshot,
    MarketArticleSource,
    QuoteRow,
    SnapshotKrTreasury,
    SnapshotUsOvernight,
} from '@/entities/market-article/model';
import { KR_ARTICLE_SECTOR_GROUPS } from '@/shared/config/dashboard-tickers-kr';
import { articleIndexLabel } from '@/shared/config/marketArticle';
import { formatKoreanEokWon } from '@/shared/lib/formatKoreanUnits';
import {
    kstTimeLabel,
    todayEconomicItem,
} from '../market-report/toMarketPreopenInput';
import {
    MISSING_NAME,
    dateLabelOf,
    economicItem,
    formatLevel,
    formatSignedPct,
    formatValue,
    optionExpiryItems,
    rateRow,
    recapWithSessionDate,
    toWrapSectorFlow,
    toWrapStockMoves,
} from '../market-report/toMarketWrapInput';
import { toWrapActiveIssues } from '../market-report/toWrapActiveIssues';
import { toWrapRemarks } from '../market-report/toWrapOutcomes';
import { isBeforeAsiaClose } from './krAsiaIndices';
import { toKrWrapEarnings } from './krEarningsDetail';

/*
 * 이 파일의 한국어(`원`·`예상`·`이전` 등)는 화면 문구가 아니라 core 글 생성 모델이 읽는 입력이다
 * (I18N.md: AI 프롬프트·모델 입력). 숫자는 모두 스냅샷에서 이미 만들어진 값이고 모델은 계산하지 않는다.
 */

/** 지수 한 줄: `코스피: 2,543.21 (+1.20%)`. 라벨은 저장된 이름(`코스피`, `코스닥`)이다. */
function indexRow(row: QuoteRow): MarketWrapRow {
    return {
        label: row.nameKo,
        value: formatLevel(row.price),
        changePct: formatSignedPct(row.changePct),
        note: null,
    };
}

/** `+1조 6,843억 원` / `-1조 7,931억 원` / `0원`. 부호를 항상 붙여 순매수·순매도가 한눈에 읽히게 하고, 큰 금액은 조 단위로 끊는다. */
function formatSignedEok(value: number): string {
    return formatKoreanEokWon(value, { signed: true });
}

const FLOW_MARKET_LABEL: Readonly<Record<KrInvestorFlowRow['market'], string>> =
    { kospi: '코스피', kosdaq: '코스닥' };

/** 투자자별 순매수: 시장마다 외국인·기관·개인 순서로 한 줄씩. 값은 그 거래일의 부호 있는 금액이다. */
function investorFlowRows(
    flows: readonly KrInvestorFlowRow[]
): MarketWrapRow[] {
    return flows.flatMap(flow => {
        const label = FLOW_MARKET_LABEL[flow.market];
        const row = (group: string, value: number): MarketWrapRow => ({
            label: `${label} ${group}`,
            value: formatSignedEok(value),
            changePct: null,
            note: null,
        });
        return [
            row('외국인', flow.foreignNet),
            row('기관', flow.institutionNet),
            row('개인', flow.individualNet),
        ];
    });
}

/** 선물 한 줄: 지수처럼 소수 둘째 자리 수준과 전일 대비 등락률. 장 시작 전 글은 체결 시각을 `note`로 단다. */
function futuresRow(row: QuoteRow, note: string | null): MarketWrapRow {
    return {
        label: row.nameKo,
        value: formatLevel(row.price),
        changePct: formatSignedPct(row.changePct),
        note,
    };
}

/**
 * 장 시작 전 선물 행의 설명. 전 거래일 정규장 종가에 멈춘 값이면 그렇다고 못 박는다 — 네이버 증권은 야간 체결을 주지 않아
 * 월요일 아침 글에는 금요일 종가가 온다. 모델이 이 등락을 지금 거래 중인 움직임으로 쓰지 않게 한다.
 */
function futuresNote(row: QuoteRow, sessionDate: string): string | null {
    if (row.asOf === null) return null;
    const time = kstTimeLabel(row.asOf, sessionDate);
    return isPreviousCloseFutures(row)
        ? `전 거래일 정규장 종가(${time} 마지막 체결)이고 지금 거래 중인 가격이 아니다`
        : `${time} 체결 기준`;
}

/** 환율 한 줄: 원화 값이라 `원`을 붙인다. 오른 환율은 원화 약세라는 해석은 core 프롬프트가 한다. */
function fxRow(row: QuoteRow): MarketWrapRow {
    return {
        label: row.nameKo,
        value: `${formatLevel(row.price)}원`,
        changePct: formatSignedPct(row.changePct),
        note: null,
    };
}

/**
 * 섹터 행은 ETF 가격을 싣지 않는다(모델이 그 숫자를 지수 수준처럼 글에 옮겨 쓴다). 부호 있는 등락률을 값 자리에 둔다. 미국
 * 글의 섹터 행과 같은 규칙이다.
 */
function sectorRow(row: QuoteRow): MarketWrapRow {
    return {
        label: row.nameKo,
        value: formatSignedPct(row.changePct),
        changePct: null,
        note: null,
    };
}

/**
 * 아시아 지수 한 줄. 설명은 체결 시각이고, 그 시장 정규장이 아직 끝나지 않았으면 장중 값이라고 못 박는다 — 항셍은 한국 장 마감
 * 뒤에도 거래해 글을 만드는 시각에는 보통 장중이다. 모델이 이 등락을 그 시장 종가로 쓰지 않게 한다.
 */
function asiaIndexRow(row: QuoteRow, sessionDate: string): MarketWrapRow {
    const time =
        row.asOf === null
            ? null
            : `${kstTimeLabel(row.asOf, sessionDate)} 기준`;
    const note =
        time !== null && isBeforeAsiaClose(row) ? `${time}, 아직 장중` : time;
    return {
        label: row.nameKo,
        value: formatLevel(row.price),
        changePct: formatSignedPct(row.changePct),
        note,
    };
}

/** 국고채 3년물·10년물(한국은행 ECOS 시장금리). 기준일은 보통 전 거래일이라 설명에 적는다. */
function krTreasuryRows(
    treasury: SnapshotKrTreasury | undefined
): MarketWrapRow[] {
    if (treasury === undefined) return [];
    const { asOf } = treasury;
    return [
        ...rateRow(
            '국고채 3년물 금리',
            treasury.year3,
            treasury.prevYear3,
            asOf
        ),
        ...rateRow(
            '국고채 10년물 금리',
            treasury.year10,
            treasury.prevYear10,
            asOf
        ),
    ];
}

/** 간밤 원자재 한 줄(WTI·금). 미국 마감 글의 자산 표 값이다. */
function overnightAssetRow(row: QuoteRow): MarketWrapRow {
    return {
        label: row.nameKo,
        value: formatLevel(row.price),
        changePct: formatSignedPct(row.changePct),
        note: '미국 마감 기준',
    };
}

/**
 * 간밤 미국 장 맥락. 미국 마감 글이 있으면 한 줄 요약은 코드가 표에서 만든 그 글의 제목이고 지수 행은 그 글의 표 값이다.
 * 글이 없으면(`path`가 `null`) 직전 미국 거래일 지수 시세로 만든 등락 요약과 시세 행이다(`toSnapshotUsOvernightFromQuotes`).
 * 지수는 미국 글과 같은 이름(`articleIndexLabel`)으로 싣는다. 스냅샷의 `nameKo`는 대시보드 이름이라 그대로 넘기면 본문이 지수를 표와 다르게 부른다.
 */
function usOvernightInput(
    overnight: SnapshotUsOvernight | null
): MarketWrapUsOvernight | undefined {
    if (overnight === null) return undefined;
    return {
        summary: recapWithSessionDate(
            overnight.sessionDate,
            overnight.title,
            '(미국 현지)'
        ),
        rows: [
            ...overnight.rows.map(row => ({
                label: articleIndexLabel(row.symbol, row.nameKo),
                value: formatLevel(row.price),
                changePct: formatSignedPct(row.changePct),
                note: null,
            })),
            ...(overnight.assets ?? []).map(overnightAssetRow),
            ...(overnight.treasury10y === undefined
                ? []
                : rateRow(
                      '미국 국채 10년물 금리',
                      overnight.treasury10y.value,
                      overnight.treasury10y.previous,
                      overnight.treasury10y.asOf
                  )),
        ],
    };
}

/** KRX 정규장 시작·마감(KST). 마감 글 입력에서 장중에 나온 기사를 가리는 데 쓴다. */
const KRX_OPEN_KST = '09:00:00';
const KRX_CLOSE_KST = '15:30:00';

/** 그 세션 날짜의 정규장(09:00~15:30 KST) 안에 나온 기사인가. 그 기사의 지수·수급 수치는 장중 값이다. */
function publishedDuringSession(
    publishedAt: string,
    sessionDate: string
): boolean {
    const publishedMs = Date.parse(publishedAt);
    return (
        publishedMs >= Date.parse(`${sessionDate}T${KRX_OPEN_KST}+09:00`) &&
        publishedMs < Date.parse(`${sessionDate}T${KRX_CLOSE_KST}+09:00`)
    );
}

/**
 * 기사 한 건. 발행 시각(KST)을 함께 실어 모델이 언제 나온 기사인지 알게 한다. 마감 글에서는 정규장 안에 나온 기사에
 * `beforeClose`를 달아, core가 그 기사의 수치를 마감 값으로 쓰지 말라고 데이터 블록에 적게 한다 — 장중 기사의 수급·지수가
 * 마감 표와 맞서 검토가 글을 막았다.
 */
function wrapArticle(
    item: MarketArticleSource,
    sessionDate: string,
    markBeforeClose: boolean
): MarketWrapArticle {
    return {
        id: item.id,
        publisher: item.publisher,
        title: item.titleKo,
        summary: item.summaryKo,
        publishedLabel: kstTimeLabel(item.publishedAt, sessionDate),
        ...(markBeforeClose &&
        publishedDuringSession(item.publishedAt, sessionDate)
            ? { beforeClose: true }
            : {}),
    };
}

function nullableValue(
    value: number | null,
    unit: string | null,
    event: string
): string | null {
    return value === null ? null : formatValue(value, unit, event);
}

/**
 * 수집이 못 모은 항목을 core 이름으로 옮긴다. 한국 장 글에는 예정 실적·배당락 일정 소스가 없지만 여기에 적지 않는다 — 빈 실적·배당락
 * 목록을 core가 "한국 시장은 다루지 않음" 한 줄로 찍어(core `KR_NO_CALENDAR_LINE`) 작성·검토 모두 그 일정을 쓰지도 따지지도
 * 않는다. "못 모음"으로 알리면 모델이 "일정이 없어요"를 쓰고 검토가 그 문장을 막아 글이 표만 나갔다. 이미 공시된 잠정 실적은
 * `todayEarnings`로 따로 싣고, 못 모았으면 수집이 `todayEarnings`를 `missing`에 적는다.
 */
function missingNames(missing: readonly string[]): string[] {
    return [...new Set(missing.map(name => MISSING_NAME[name] ?? name))];
}

/**
 * 한국 장 마감 스냅샷을 core `MarketWrapInput`(`market: 'kr'`)으로 옮긴다. 순수 함수다 — 같은 스냅샷은 같은 입력이다.
 *
 * - 마감 전에 만든 브리핑은 입력에서 뺀다(수집 단계도 거르지만 저장된 스냅샷을 다시 쓰는 경로에서도 지켜지게 한다).
 * - 투자자별 순매수(`investorFlows`)와 선물(`futures`)은 스냅샷에 있을 때만 입력에 둔다(core: 없으면 구역이 없다). 못 모은 것은
 *   `missing`에 있어 모델이 "없다"고 쓰지 않는다.
 * - 자산 표는 아시아 주요 지수(닛케이·대만·상하이·항셍), 국채 표는 국고채 3년·10년이다. 옛 스냅샷이나 못 모은 날은 빈 배열이고,
 *   못 모은 것은 `missing`에 있다.
 * - 간밤 미국 장 행에는 미국 마감 글의 WTI·금과 미국 국채 10년물이 있으면 붙는다(장 시작 전 글도 같다).
 */
export function toKrMarketWrapInput(
    snapshot: KrCloseSnapshot
): MarketWrapInput {
    const usOvernight = usOvernightInput(snapshot.usOvernight);
    const flows = investorFlowRows(snapshot.investorFlows ?? []);
    const futures = (snapshot.futures ?? []).map(row => futuresRow(row, null));
    const activeIssues = toWrapActiveIssues(snapshot.activeIssues);
    const remarks = toWrapRemarks(snapshot.remarks);
    // 그 세션 날짜에 DART에 공시된 잠정 실적. 옛 스냅샷에는 필드가 없다.
    const todayEarnings = toKrWrapEarnings(snapshot.provisionalEarnings);
    // 마켓 페이지(한국)와 같은 묶음으로 센 그날 흐름. 글 전용 업종(조선·방산·전력기기)은 수에만 들어간다.
    const sectorFlow = toWrapSectorFlow(
        snapshot.sectors,
        KR_ARTICLE_SECTOR_GROUPS
    );
    // 마켓 페이지 대형주의 종가·등락률. 옛 스냅샷에는 필드가 없다.
    const stockMoves = toWrapStockMoves(snapshot.stockMoves, 'krw');
    return {
        market: 'kr',
        dateLabel: dateLabelOf(snapshot.sessionDate),
        earlyClose: false,
        indices: snapshot.indices.map(indexRow),
        sectors: snapshot.sectors.map(sectorRow),
        ...(sectorFlow === undefined ? {} : { sectorFlow }),
        ...(stockMoves.length === 0 ? {} : { stockMoves }),
        assets: (snapshot.asiaIndices ?? []).map(row =>
            asiaIndexRow(row, snapshot.sessionDate)
        ),
        treasury: krTreasuryRows(snapshot.krTreasury),
        releasedEvents: snapshot.releasedToday.flatMap(row =>
            row.actual === null
                ? []
                : [
                      {
                          name: row.nameKo,
                          actual: formatValue(row.actual, row.unit, row.event),
                          estimate: nullableValue(
                              row.estimate,
                              row.unit,
                              row.event
                          ),
                          previous: nullableValue(
                              row.previous,
                              row.unit,
                              row.event
                          ),
                          interpretation: row.interpretationKo,
                      },
                  ]
        ),
        nextSession: {
            dateLabel: dateLabelOf(snapshot.nextSession.date),
            economic: [
                ...snapshot.nextSession.economic.map(economicItem),
                ...optionExpiryItems('kr', snapshot.nextSession.optionExpiry),
            ],
            earnings: [],
            exDividends: [],
        },
        briefingSummary:
            snapshot.briefing?.afterClose === true
                ? snapshot.briefing.summary
                : null,
        newsDigest:
            snapshot.newsDigest === null
                ? null
                : {
                      currentDriver: snapshot.newsDigest.currentDriverKo,
                      keyEvents: snapshot.newsDigest.keyEventsKo,
                  },
        ...(snapshot.fx.length === 0 ? {} : { fx: snapshot.fx.map(fxRow) }),
        ...(flows.length === 0 ? {} : { investorFlows: flows }),
        ...(futures.length === 0 ? {} : { futures }),
        ...(activeIssues === undefined ? {} : { activeIssues }),
        ...(remarks === undefined ? {} : { remarks }),
        ...(todayEarnings === undefined ? {} : { todayEarnings }),
        ...(usOvernight === undefined ? {} : { usOvernight }),
        missing: missingNames(snapshot.missing),
        articles: snapshot.news.map(item =>
            wrapArticle(item, snapshot.sessionDate, true)
        ),
    };
}

/**
 * 한국 장 시작 전 스냅샷을 core `MarketWrapPreopenInput`(`market: 'kr'`)으로 옮긴다. 순수 함수다.
 *
 * `futures`는 core 입력 타입이 요구한다: 스냅샷에 코스피 200 선물이 있으면 체결 시각을 `note`로 달아 싣고, 없으면 빈 배열이다
 * (core는 선물 행이 없어도 간밤 미국 장이 있으면 글을 쓴다). 전 거래일 종가에 멈춘 선물은 간밤 미국 장이 있으면 싣지 않는다 — 설명을
 * 달아도 모델이 "거래되고 있어요"나 "종가보다 높은 종가"로 쓴다(2026-12-24 실측). 표에는 그대로 나온다.
 *
 * 전 거래일 투자자별 순매수는 있을 때만 싣는다. `previousClose.url`은 core가 모델 입력에 찍지 않으므로 모델은 링크를 보지
 * 못한다.
 */
export function toKrMarketPreopenInput(
    snapshot: KrPreopenSnapshot
): MarketWrapPreopenInput {
    const usOvernight = usOvernightInput(snapshot.usOvernight);
    const flows = investorFlowRows(snapshot.investorFlows ?? []);
    const activeIssues = toWrapActiveIssues(snapshot.activeIssues);
    const remarks = toWrapRemarks(snapshot.remarks, 'kst');
    // 전 거래일 이후 DART에 공시된 잠정 실적(전 거래일 마감 글에 실은 것은 수집이 뺐다).
    const todayEarnings = toKrWrapEarnings(snapshot.provisionalEarnings);
    return {
        session: 'preopen',
        market: 'kr',
        dateLabel: dateLabelOf(snapshot.sessionDate),
        earlyClose: false,
        futures: (snapshot.futures ?? [])
            .filter(
                row => usOvernight === undefined || !isPreviousCloseFutures(row)
            )
            .map(row =>
                futuresRow(row, futuresNote(row, snapshot.sessionDate))
            ),
        ...(flows.length === 0 ? {} : { investorFlows: flows }),
        today: {
            dateLabel: dateLabelOf(snapshot.today.date),
            economic: [
                ...snapshot.today.economic.map(row =>
                    todayEconomicItem(row, snapshot)
                ),
                ...optionExpiryItems('kr', snapshot.today.optionExpiry),
            ],
            earnings: [],
            exDividends: [],
        },
        ...(snapshot.previousClose === null
            ? {}
            : {
                  previousClose: {
                      summary: recapWithSessionDate(
                          snapshot.previousClose.sessionDate,
                          snapshot.previousClose.title
                      ),
                      url: snapshot.previousClose.path,
                  },
              }),
        ...(snapshot.fx.length === 0 ? {} : { fx: snapshot.fx.map(fxRow) }),
        ...(usOvernight === undefined ? {} : { usOvernight }),
        ...(activeIssues === undefined ? {} : { activeIssues }),
        ...(remarks === undefined ? {} : { remarks }),
        ...(todayEarnings === undefined ? {} : { todayEarnings }),
        articles: snapshot.news.map(item =>
            wrapArticle(item, snapshot.sessionDate, false)
        ),
        missing: missingNames(snapshot.missing),
    };
}
