import type { IndexTicker } from '@y0ngha/siglens-core';
import { isDefaultOnFlagEnabled } from '@/shared/lib/defaultOnEnvFlag';

/**
 * 미국 장 마감 글(`/market/daily`)이 쓰는 상수.
 *
 * 러셀 2000과 금은 대시보드 범위(`US_DASHBOARD_SCOPE`)에 없어서 글 쪽에서만 더한다 — 대시보드 캐시 지문과
 * `/market` 화면을 바꾸지 않는다.
 */

/** 러셀 2000(소형주 지수). FMP `^RUT`가 200으로 응답한다(2026-12-10 실측). */
export const RUSSELL_2000: IndexTicker = {
    symbol: 'RUT',
    fmpSymbol: '^RUT',
    displayName: 'Russell 2000',
    koreanName: '러셀 2000',
};

/** 금 선물 시세 심볼(FMP). 유가·천연가스·달러 인덱스는 FMP가 402라 이 단계에서는 싣지 않는다. */
export const GOLD_SYMBOL = 'GCUSD';

/**
 * 사이트맵에 싣는 글의 범위(일). 좁게 시작해 색인이 따라오는 것을 보고 넓힌다(spec §14-7).
 */
export const MARKET_ARTICLE_SITEMAP_DAYS = 60;

/**
 * 색인 대상이 되려면 요약과 단락을 합친 서술이 이 글자 수(공백 제외, 코드포인트) 이상이어야 한다.
 *
 * 레포에는 서술 길이를 직접 재는 색인 게이트가 없다. 가장 가까운 기준은 두 가지다. 설명문은
 * 150~160자 안의 한두 문장이고(`UX_WRITING.md#UW-12`), 평이화 설명은 40자 미만이면 내용이 없는 것으로
 * 본다(`PLAIN_DESCRIPTION_MIN_LENGTH`). 글의 서술은 요약 두세 문장(설명문 한 덩이, 약 150자)에 3~6단락
 * (plan §1-2)이라, 단락 하나가 최소 한두 문장(약 80자)이라고 보고 3단락 하한을 더해 400으로 잡았다.
 * 이보다 짧으면 표만 있는 글에 가까워 noindex로 둔다. 첫 2주 실측으로 조정한다.
 */
export const MARKET_ARTICLE_MIN_NARRATIVE_CHARS = 400;

/**
 * 시장 글 크론의 킬 스위치. **기본 켜짐** — `false`/`0`/`off`/`no`만 끈다(`isDefaultOnFlagEnabled`).
 * 꺼지면 크론은 아무것도 부르지 않고 끝나며, 페이지는 마지막 발행분을 그대로 보여 준다.
 */
export function isMarketReportEnabled(): boolean {
    return isDefaultOnFlagEnabled(process.env.MARKET_REPORT_ENABLED);
}
