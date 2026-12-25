import type {
    NaverIndexClose,
    NaverIndexMarket,
} from '@/shared/api/naver/naverIndexMarket';
import { kstDateKey } from '@/shared/lib/etTimeUtils';

/**
 * 마감 글과 `/market/kr` 대시보드의 코스피·코스닥을 공식 종가로 바꾸는 순수 판정.
 *
 * 야후의 KRX 시세는 20분 늦다. 마감 글은 15:50 KST에 모으므로 지수 행이 15:30:30 값, 곧 종가 단일가 체결이 다 반영되기 전
 * 값이었고, 2026-12-14~24의 아홉 세션 모두 공식 종가와 끝자리가 달랐다(12-15: 발행 -2.38%, 공식 -2.36%). 네이버 지수는
 * 지연이 없다. 같은 글의 섹터 ETF·종목 112칸은 모두 맞았으므로 지수 두 개만 바꾼다. 미국 쪽 짝은 `officialClose.ts`다.
 */

/** 대시보드·글의 지수 심볼 ↔ 네이버 시장 코드. */
export const KR_INDEX_NAVER_MARKETS: Readonly<
    Record<'KS11' | 'KQ11', NaverIndexMarket>
> = {
    KS11: 'KOSPI',
    KQ11: 'KOSDAQ',
};

/** 두 공급자 가격이 이보다 크게 다르면 어느 쪽이 맞는지 알 수 없다. 위 실측의 야후 오차는 0.02포인트 안팎이다. */
const MAX_PRICE_GAP_RATIO = 0.01;

interface KrOfficialCloseInput {
    /** 공급자(야후) 행. */
    provider: { price: number; changePct: number };
    naver: NaverIndexClose | null | undefined;
    /** 그 세션의 마감 시각(epoch ms). */
    closeAtMs: number;
}

type KrOfficialCloseResult =
    /** 네이버가 알려 준 공식 종가·당일 등락률(%)·값의 시각(ISO). */
    | {
          status: 'official';
          price: number;
          changePct: number;
          tradedAt: string;
      }
    /** 네이버에서 그 세션의 종가를 확인하지 못했다. */
    | { status: 'unconfirmed' }
    /** 두 공급자가 어긋난다. */
    | { status: 'mismatch' };

/**
 * 네이버 값이 그 세션의 종가인지, 공급자 행과 어긋나지 않는지 본다.
 *
 * 값의 시각은 마감(15:30) 이후이기만 하면 된다. 종가 단일가가 반영된 마지막 값이 어떤 날은 15:30에, 어떤 날은 15:32에
 * 찍힌다(2026-12-18~24). 그보다 늦은 시각을 요구하면 15:30에 끝난 날의 종가를 버리게 된다. 마감 직후 몇 초 동안의 값은
 * 아직 종가가 아닐 수 있지만, 글은 마감 20분 뒤에 읽고 대시보드는 그동안 5분마다 다시 읽는다(`dashboardCacheTtlSeconds`).
 */
export function krOfficialCloseOf({
    provider,
    naver,
    closeAtMs,
}: KrOfficialCloseInput): KrOfficialCloseResult {
    if (naver === null || naver === undefined) return { status: 'unconfirmed' };
    const tradedAtMs = Date.parse(naver.tradedAt);
    // 다음 날 개장 전 동시호가에는 네이버가 그날 날짜의 예상 지수를 낼 수 있어, 시각이 뒤인 것만으로는 부족하다.
    if (
        !(tradedAtMs >= closeAtMs) ||
        kstDateKey(new Date(tradedAtMs)) !== kstDateKey(new Date(closeAtMs))
    )
        return { status: 'unconfirmed' };
    if (Math.abs(naver.price / provider.price - 1) > MAX_PRICE_GAP_RATIO)
        return { status: 'mismatch' };
    return {
        status: 'official',
        price: naver.price,
        changePct: naver.changePct,
        tradedAt: naver.tradedAt,
    };
}
