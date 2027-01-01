import 'server-only';
// 펀더멘털 탭의 색인 판정은 프로필 게이트, 상품 종류, 펀드 데이터를 함께 본다. 페이지 본문이 같은 순서로 404와 펀드 화면을
// 가르므로, 메타데이터와 프리웜 스탬프가 이 함수 하나를 불러야 판정이 갈리지 않는다.
import { loadFundFacts } from '@/entities/fund-profile/server/loadFundFacts';
import { isFundKind } from '@/entities/ticker/lib/fundKind';
import { getProfileResilient } from '@/entities/ticker/server/getProfileResilient';
import { loadPageInstrument } from '@/entities/ticker/server/loadPageInstrumentProfile';
import type { AssetInfo } from '@/shared/lib/types';
import type { FundamentalFactsResult } from '../model';
import { getFundamentalFacts } from './getFundamentalFacts';

/** 색인 여부와, 입력이 판정할 수 있는 상태였는지(`complete`가 `false`면 스탬프를 남기지 않는다). */
export type FundamentalIndexability = Pick<
    FundamentalFactsResult,
    'complete' | 'indexable'
>;

/**
 * `/[symbol]/fundamental`의 색인 판정.
 *
 * 1. 프로필을 읽지 못함: 본문은 안내를 그린다 → noindex(불완전).
 * 2. 프로필 없음: 본문은 404다 → noindex(확정).
 * 3. 상품 종류를 읽지 못함(`settled`): 펀드를 회사로 봤을 수 있다 → noindex(불완전).
 * 4. 펀드: 상위 보유 종목이 있고 개요 값이 둘 이상일 때(`loadFundFacts`).
 * 5. 회사: 사실 블록이 기준 수 이상일 때(`getFundamentalFacts`).
 *
 * 모두 본문과 같은 캐시 항목과 요청 캐시를 읽는다(CONVENTIONS CP-2). Redis 쓰기는 하지 않는다.
 */
export async function getFundamentalIndexability(
    symbol: string,
    assetInfo: AssetInfo
): Promise<FundamentalIndexability> {
    const [{ profile, degraded }, { instrument, settled }] = await Promise.all([
        getProfileResilient(symbol),
        loadPageInstrument(symbol, assetInfo),
    ]);
    if (degraded) return { indexable: false, complete: false };
    if (profile === null) return { indexable: false, complete: true };
    if (!settled) return { indexable: false, complete: false };
    const { indexable, complete } = isFundKind(instrument?.kind)
        ? await loadFundFacts(symbol, assetInfo.fmpSymbol, instrument)
        : await getFundamentalFacts(symbol);
    return { indexable, complete };
}
