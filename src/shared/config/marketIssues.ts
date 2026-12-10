import type { MarketIssueReactionMetric } from '@y0ngha/siglens-core';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, MS_PER_SECOND } from './time';

/**
 * 주요 이슈 판정(`market-pulse`의 `issues` 단계)의 siglens 쪽 상수. 게이트 값(매체 수·반응 크기·승격 비율)은 core의
 * `MARKET_ISSUE_THRESHOLDS`가 소유하므로 여기에 복사하지 않는다 — 이 파일은 core가 모르는 것(어느 시세 열이 어느 지표인가,
 * 어떤 창으로 재는가)만 둔다. 값의 근거는 2026-11-13~12-10 뉴스를 15분마다 다시 돌려 본 재생이다(기준 시세 60분 전, 닫힌 시장, 하위 브랜드 합치기 등).
 */

/** 이슈를 묶는 시장. 지금은 미국 일반 피드뿐이다(한국은 별도 피드·지표라 후속). */
export const MARKET_ISSUE_MARKET = 'us';

/**
 * 반응을 재는 지표 → `macro_snapshots`의 종목. core 반응 지표 8개와 1:1이다.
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
