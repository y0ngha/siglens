import type { MarketIssueReactionMetric } from '@y0ngha/siglens-core';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, MS_PER_SECOND } from './time';

/**
 * 주요 이슈 판정(`market-pulse`의 `issues` 단계)의 siglens 쪽 상수. 게이트 값(매체 수·반응 크기·승격 비율)은 core의
 * `MARKET_ISSUE_THRESHOLDS`가 소유하므로 여기에 복사하지 않는다 — 이 파일은 core가 모르는 것(어느 시세 열이 어느 지표인가,
 * 어떤 창으로 재는가)만 둔다. 값의 근거는 2026-11-13~12-10 뉴스를 15분마다 다시 돌려 본 재생이다(기준 시세 60분 전, 닫힌 시장, 하위 브랜드 합치기 등).
 */

/** 이슈를 묶는 시장. `market_issues.market` 열의 값이다. 한국은 `MARKET_ISSUES_KR_ENABLED`로 따로 켠다. */
export const MARKET_ISSUE_MARKETS = ['us', 'kr'] as const;
export type MarketIssueMarket = (typeof MARKET_ISSUE_MARKETS)[number];

/**
 * core 3.11 묶기 규칙(48시간 합류 상한·일반어 가드·제목 유사도 단계·합치기 단계)을 켜는 시장. 한국만 켠다: 한국 14일 재생에서
 * 효과를 확인했고, 미국은 재생 데이터가 없어 운영 동작을 바꾸지 않는다. 미국 재생으로 회귀가 없음을 보면 'us'를 더한다.
 */
export const CORE_CLUSTER_RULES_MARKETS: ReadonlySet<MarketIssueMarket> =
    new Set(['kr']);

/**
 * 반응을 재는 지표 → `macro_snapshots`의 종목. core 반응 지표 10개와 1:1이다(코스피·코스닥은 한국 이슈에서만 읽는다).
 * 금(`GCUSD`)·비트코인(`BTCUSD`)·VIX는 FMP, 나머지는 Yahoo다. 금리(`^TNX`)는 `macroChangeUnit`이 bp로 읽는다.
 */
export const MARKET_ISSUE_REACTION_INSTRUMENTS: Readonly<
    Record<MarketIssueReactionMetric, string>
> = {
    index_futures: 'ES=F',
    vix: '^VIX',
    us10y: '^TNX',
    dxy: 'DX-Y.NYB',
    wti: 'CL=F',
    gold: 'GCUSD',
    btc: 'BTCUSD',
    usdkrw: 'KRW=X',
    kospi: '^KS11',
    kosdaq: '^KQ11',
};

/**
 * 시장별로 재는 반응 지표. 미국은 코스피·코스닥을 읽지 않는다(core도 미국 판정에서 무시한다). 한국은 자기 지수 선물(코스피 200
 * 선물)을 시세 슬롯에 두지 않아 `index_futures`를 빼고(미국 S&P 500 선물 값을 한국 선물로 읽으면 안 된다), 지수 둘과 원/달러에
 * 글로벌 지표(VIX·금리·달러·유가·금·비트코인, core가 한국 판정에도 미국 값을 쓴다)를 더한다.
 */
export const MARKET_ISSUE_REACTION_METRICS: Readonly<
    Record<MarketIssueMarket, readonly MarketIssueReactionMetric[]>
> = {
    us: [
        'index_futures',
        'vix',
        'us10y',
        'dxy',
        'wti',
        'gold',
        'btc',
        'usdkrw',
    ],
    kr: [
        'kospi',
        'kosdaq',
        'usdkrw',
        'vix',
        'us10y',
        'dxy',
        'wti',
        'gold',
        'btc',
    ],
};

/**
 * "열려 있는 시장이 있는가"(`marketsClosed`의 반대)를 가르는 지표. 미국은 비트코인 말고 보도 뒤 시세가 있는 지표 어느 것이든이다
 * (선물·환율이 거의 쉬지 않는다). 한국은 **한국 거래소의 지수 둘**만 본다: 장이 닫힌 밤에는 환율·글로벌 선물이 움직여도 한국
 * 사건의 반응으로 읽지 않고 후보로 두었다가 다음 장 시작에 다시 잰다.
 */
export const MARKET_ISSUE_OPEN_GATE_METRICS: Readonly<
    Record<MarketIssueMarket, readonly MarketIssueReactionMetric[]>
> = {
    us: ['index_futures', 'vix', 'us10y', 'dxy', 'wti', 'gold', 'usdkrw'],
    kr: ['kospi', 'kosdaq'],
};

/**
 * 기준 시세는 첫 보도 **60분 전**의 슬롯이다. 뉴스는 가격이 움직인 뒤에 나오는 일이 많아 보도 시각을 기준으로 하면
 * 이미 지난 움직임을 놓친다(재생에서 확인). 스펙의 "보도 뒤 1시간 안"은 이 값에 맞춰 고친다.
 */
export const MARKET_ISSUE_BASELINE_BEFORE_MS = 60 * MS_PER_MINUTE;

/** 반응은 첫 보도 **60분 뒤**까지의 움직임이다. 그 시각이 아직 안 왔으면 지금까지 모인 슬롯으로 잰다. */
export const MARKET_ISSUE_REACTION_AFTER_MS = 60 * MS_PER_MINUTE;

/**
 * 슬롯의 시세 시각(`quote_at`)이 슬롯 시작보다 이만큼 넘게 앞서면 그 시장은 닫혀 있던 것이다(주말·휴장·선물 휴식).
 * 닫힌 슬롯은 반응 계산에서 뺀다 — 안 그러면 마지막 체결가가 매 슬롯 복사돼 "움직임 없음"으로 읽힌다.
 */
export const MARKET_ISSUE_STALE_QUOTE_MS = 30 * MS_PER_MINUTE;

/** 첫 보도 이후 첫 신선한 슬롯이 이보다 늦으면 그 지표는 보도 시각에 닫혀 있었던 것이라 다시 열린 슬롯부터 잰다. */
export const MARKET_ISSUE_CLOSED_GAP_MS = 30 * MS_PER_MINUTE;

/** 기준 슬롯을 찾으려고 거슬러 읽는 최대 범위. 긴 연휴(4일)를 덮는다. */
export const MARKET_ISSUE_BASELINE_LOOKBACK_MS = 5 * MS_PER_DAY;

/**
 * 이미 이슈인 묶음은 새 기사가 없어도 마지막 기사 뒤 이 시간 동안 다시 판정한다. 반응(+60분)이 쌓이면서 강도가 변해
 * 확대·완화로 가는 것을 놓치지 않으려는 창이다(보도 60분 + 반응 60분).
 */
export const MARKET_ISSUE_REEVALUATE_WINDOW_MS = 120 * MS_PER_MINUTE;

/** 예정된 일정(FOMC·CPI·고용·금통위)이 묶음에 통과를 빌려주는 창: 발표 시각부터 이 시간 안에 기사가 있어야 한다. */
export const MARKET_ISSUE_SCHEDULED_AFTER_MS = 24 * MS_PER_HOUR;

/** 일정을 읽는 범위: 가장 오래 열려 있는 이슈(48시간 + 발표 후 24시간 창)를 덮는다. */
export const MARKET_ISSUE_CALENDAR_LOOKBACK_MS = 3 * MS_PER_DAY;

/** 한 tick이 읽는 기사 수 상한. 6시간 시장 전체 기사는 보통 수십 건이라 폭주 방어용이다. */
export const MARKET_ISSUE_WINDOW_ARTICLE_LIMIT = 1000;

/** `issues` 단계의 시간 상한(밀리초). 넘으면 새 묶음을 시작하지 않고 끝낸다. 락 TTL(14분) 안에 들어가도록 짧게 둔다. */
export const MARKET_ISSUE_STEP_BUDGET_MS = 90 * MS_PER_SECOND;

/**
 * 미국 단계가 공용 시간 상한(`MARKET_ISSUE_STEP_BUDGET_MS`)을 다 써도 한국 단계가 최소로 보장받는 시간. 하드 마감은 이 몫보다
 * 우선한다.
 */
export const MARKET_ISSUE_KR_MIN_STEP_MS = 20 * MS_PER_SECOND;

/** 브리프를 한 tick에 쓰는 이슈 수 상한. 피크(`isDeepSeekPeak`)에는 한 건으로 줄여 호출 수를 낮춘다(뉴스 보강과 같은 원칙). */
export const MARKET_ISSUE_BRIEF_PER_TICK = 2;
export const MARKET_ISSUE_BRIEF_PER_TICK_PEAK = 1;

/**
 * 브리프 한 건(쓰기, 결정 검사, 검토, 한 번의 고쳐쓰기, 재검토 = 모델 호출 최대 4번)에 주는 시간. 넘으면 호출을 끊어 공급자 오류로
 * 기록한다. `brief.run`에 신호 하나를 넘기므로 이 시간은 호출 하나가 아니라 **사슬 전체**의 상한이다.
 *
 * 왜 360초인가: 실제 DeepSeek pro 호출 하나가 출력 8~10천 토큰에 75~90초라 쓰기(~90) + 검토(~75) + 고쳐쓰기(~90, 짧은 날은 8초)
 * + 재검토(~30~75)가 이어지면 200초는 최악 사슬(약 90 x 4 = 360초)의 절반이라 정상 경로도 `AbortError`로 끊겼다(실측: 89 + 75 + 8 + 27초 만에 걸림). 공급자 오류로 기록되면 재시도 간격이 30분 x 2^n으로 밀려 이슈가 몇 시간 숨는다.
 * 호출당 90초 x 4번이 들어가는 360초로 올린다. 다시 재려면 시장 맥박 브리프를 한 번 돌리고 그 실행의 `[Usage]`·
 * `[DeepSeek] Response time` 로그 줄에서 호출별 `latencyMs`를 합산한다.
 *
 * 락(14분 = 840초) 안에 끝나도록 크론이 `run 진입 + 840초 - 30초(여유) - 360초 = 450초`를 지나면 새 브리프를 시작하지 않는다
 * (`market-pulse/leaseTiming.ts`). 시작하는 브리프가 상한까지 가도 810초에 끝나고, 시도 기록 저장과 락 해제에 30초가 남는다.
 * 대가: 뉴스 단계가 450초를 넘기는 tick은 브리프를 다음 tick으로 미룬다(보통 tick은 40~60초에 끝난다). 락 TTL을 늘리지 않는
 * 이유는 tick 간격(15분)보다 길어지면 다음 tick과 겹치기 때문이다.
 */
export const MARKET_ISSUE_BRIEF_CALL_TIMEOUT_MS = 360 * MS_PER_SECOND;

/** 브리프가 필요한 이슈를 한 번에 읽는 수. 간격·상한에 걸려 이번에 못 쓰는 이슈가 앞을 막지 않게 예산보다 넉넉히 읽는다. */
export const MARKET_ISSUE_BRIEF_CANDIDATE_LIMIT = 20;

/**
 * 브리프가 검증된 이슈의 IndexNow 제출을 미루는 시간. 태그 무효화는 다음 요청이 새로 굽는 방식이라 곧바로 알리면 검색
 * 엔진이 옛 렌더를 볼 수 있다(처음 생기는 주소라 보통 그대로 굽히지만 여유를 둔다).
 */
export const MARKET_ISSUE_INDEXNOW_DELAY_MS = 15 * MS_PER_MINUTE;
