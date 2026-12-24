import type {
    MarketWrapPreopenInput,
    MarketWrapRow,
    MarketWrapScheduleItem,
} from '@y0ngha/siglens-core';
import type {
    CalendarRow,
    UsPreopenSnapshot,
} from '@/entities/market-article/model';
import { KST_OFFSET_HOURS, MS_PER_HOUR } from '@/shared/config/time';
import { hasActualResult } from '@/widgets/economy/utils/calendarValueParts';
import {
    MISSING_NAME,
    dateLabelOf,
    economicItem,
    exDividendItem,
    formatLevel,
    formatMoney,
    formatSignedPct,
    formatValue,
    optionExpiryItems,
    recapWithSessionDate,
} from './toMarketWrapInput';
import { toWrapActiveIssues } from './toWrapActiveIssues';
import { toWrapExpectations } from './toWrapExpectations';
import { toWrapEarnings, toWrapRemarks } from './toWrapOutcomes';

/*
 * 이 파일의 한국어(`한국 시간`·`장 시작 전`·`예상 주당순이익` 등)는 화면 문구가 아니라 core 글 생성 모델이 읽는 입력이다
 * (I18N.md: AI 프롬프트·모델 입력). 시각 문구는 모델이 그대로 옮겨 쓴다(core 규칙: 시각을 바꾸거나 계산하지 않는다).
 */

/** 새벽·오전·오후·밤으로 나누는 KST 시(0~23)의 경계. */
const KST_DAWN_END_HOUR = 6;
const KST_NOON_HOUR = 12;
const KST_EVENING_START_HOUR = 18;
const HOURS_ON_CLOCK = 12;

function kstPeriod(hour: number): string {
    if (hour < KST_DAWN_END_HOUR) return '새벽';
    if (hour < KST_NOON_HOUR) return '오전';
    if (hour < KST_EVENING_START_HOUR) return '오후';
    return '밤';
}

/**
 * 발표 시각(UTC ISO)을 모델이 옮겨 쓸 한국 시간 문구로. 미국 날짜(`sessionDate`)와 한국 날짜가 다르면(미국 저녁·새벽 발표는
 * 한국에서 다음 날이다) 날짜를 앞에 붙인다. 정각이면 분을 쓰지 않는다. 예: `한국 시간 밤 10시 30분`, `한국 시간 12월 11일 새벽 3시`.
 */
export function kstTimeLabel(isoUtc: string, sessionDate: string): string {
    const kst = new Date(Date.parse(isoUtc) + KST_OFFSET_HOURS * MS_PER_HOUR);
    const kstDate = kst.toISOString().slice(0, 10);
    const hour = kst.getUTCHours();
    const minute = kst.getUTCMinutes();
    const clockHour =
        hour % HOURS_ON_CLOCK === 0 ? HOURS_ON_CLOCK : hour % HOURS_ON_CLOCK;
    const day = kstDate === sessionDate ? '' : `${dateLabelOf(kstDate)} `;
    const clock = `${kstPeriod(hour)} ${clockHour}시${minute === 0 ? '' : ` ${minute}분`}`;
    return `한국 시간 ${day}${clock}`;
}

/**
 * 오늘 일정의 경제지표 한 줄. 글을 쓰기 전에 이미 발표된 지표(한국 소비자심리지수는 오전 6시, 글은 8시)는 그렇다고 못 박고 결과를
 * 싣는다. 결과를 빼고 예상만 넘기면 모델이 지난 시각의 발표를 "예정"이라고 쓴다. 발표 시각이 자료를 모은 시각(`collectedAt`)보다
 * 뒤이거나 결과가 자리표시값 `0`이면 아직 발표 전이다.
 */
export function todayEconomicItem(
    row: CalendarRow,
    {
        sessionDate,
        collectedAt,
    }: Pick<UsPreopenSnapshot, 'sessionDate' | 'collectedAt'>
): MarketWrapScheduleItem {
    const { label, detail } = economicItem(row);
    const time = kstTimeLabel(row.date, sessionDate);
    const parts =
        row.actual !== null &&
        hasActualResult(row) &&
        Date.parse(row.date) <= Date.parse(collectedAt)
            ? [
                  `${time}에 이미 발표됨`,
                  `결과 ${formatValue(row.actual, row.unit, row.event)}`,
                  detail,
              ]
            : [time, detail];
    return { label, detail: parts.filter(part => part !== null).join(', ') };
}

function futuresRow(row: UsPreopenSnapshot['futures'][number]): MarketWrapRow {
    return {
        label: row.nameKo,
        value: formatLevel(row.price),
        changePct: formatSignedPct(row.changePct),
        note: '전 거래일 정산가 대비',
    };
}

function premarketMoverRow(
    row: NonNullable<UsPreopenSnapshot['premarketMovers']>[number]
): MarketWrapRow {
    return {
        label: `${row.nameKo}(${row.symbol})`,
        value: `${formatMoney(row.price)}달러`,
        changePct: formatSignedPct(row.changePct),
        note: '프리마켓, 전 거래일 종가 대비',
    };
}

/**
 * 장 시작 전 스냅샷을 core `MarketWrapPreopenInput`(표시용 문자열)으로 옮긴다. 순수 함수다.
 *
 * - 오늘 실적은 **장 시작 전(`bmo`)만** 싣는다(core 입력의 "장 시작 전 실적" 자리). 발표 시점을 모르는 종목은 입력에서 빼고,
 *   수집 단계가 `missing`에 `earnings`를 적어 모델이 "실적이 없다"고 쓰지 않게 한다.
 * - `previousClose`는 전 거래일 마감 글의 제목이다(코드가 표에서 만든 문장이라 숫자가 표와 같다). `url`은 core 입력 타입이 요구해
 *   넣지만 core가 모델 입력에 찍지 않으므로 모델은 링크를 보지 못한다(링크는 화면이 따로 단다).
 * - `premarketMovers`는 스냅샷에 있을 때만 싣는다(원인은 `articles`에 있는 것만 쓰라는 규칙이 core 입력 계약이다).
 * - `missing`은 core 규칙 문구와 이름을 맞춘다(`exDividends` → `ex_dividend`).
 */
export function toMarketPreopenInput(
    snapshot: UsPreopenSnapshot
): MarketWrapPreopenInput {
    const { today } = snapshot;
    const expectations = toWrapExpectations(snapshot.expectations);
    const activeIssues = toWrapActiveIssues(snapshot.activeIssues);
    const todayEarnings = toWrapEarnings(snapshot.overnightEarnings);
    const remarks = toWrapRemarks(snapshot.remarks, 'et');
    return {
        session: 'preopen',
        dateLabel: dateLabelOf(snapshot.sessionDate),
        earlyClose: snapshot.earlyClose,
        futures: snapshot.futures.map(futuresRow),
        ...(snapshot.premarketMovers === undefined
            ? {}
            : {
                  premarketMovers:
                      snapshot.premarketMovers.map(premarketMoverRow),
              }),
        today: {
            dateLabel: dateLabelOf(today.date),
            economic: [
                ...today.economic.map(row => todayEconomicItem(row, snapshot)),
                ...optionExpiryItems('us', today.optionExpiry),
            ],
            earnings: today.earnings.flatMap(item =>
                item.timing === 'bmo'
                    ? [
                          {
                              label: `${item.nameKo}(${item.symbol})`,
                              detail:
                                  item.epsEstimated === null
                                      ? '장 시작 전'
                                      : `장 시작 전, 예상 주당순이익 ${formatMoney(item.epsEstimated)}달러`,
                          },
                      ]
                    : []
            ),
            exDividends: today.exDividends.map(exDividendItem),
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
        ...(expectations === undefined ? {} : { expectations }),
        ...(activeIssues === undefined ? {} : { activeIssues }),
        ...(todayEarnings === undefined ? {} : { todayEarnings }),
        ...(remarks === undefined ? {} : { remarks }),
        articles: snapshot.news.map(item => ({
            id: item.id,
            publisher: item.publisher,
            title: item.titleKo,
            summary: item.summaryKo,
        })),
        missing: snapshot.missing.map(name => MISSING_NAME[name] ?? name),
    };
}
