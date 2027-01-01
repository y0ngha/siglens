import 'server-only';
// 재무제표 탭의 색인 판정은 자산 분류(ETF·지수 제외)와 프로필 게이트를 함께 본다 — 페이지 본문이 같은
// 순서로 안내 화면·404를 가르므로, 메타데이터·프리웜 스탬프가 같은 함수를 불러야 판정이 갈리지 않는다.
import { classifyAssetStrict } from '@/entities/ticker/lib/assetClassification';
import { isFundKind } from '@/entities/ticker/lib/fundKind';
import { getProfileResilient } from '@/entities/ticker/server/getProfileResilient';
import { loadPageInstrument } from '@/entities/ticker/server/loadPageInstrumentProfile';
import type { AssetInfo } from '@/shared/lib/types';
import {
    hasIndexableFinancialStatements,
    isEmptyFinancialsSnapshot,
} from '../lib/financialsSnapshot';
import { getFinancialsSnapshot } from './getFinancialsSnapshot';

export interface FinancialsIndexability {
    /** 이 렌더가 색인 대상인가. `complete`가 false면 항상 false다. */
    readonly indexable: boolean;
    /**
     * 입력이 판정할 수 있는 상태였는가. 프로필 degrade나 재무 3표가 모두 빈 경우(대개 FMP 일시 장애 —
     * 본문은 안내 화면을 그린다)는 false다. 프리웜 스탬프는 이 판정을 남기지 않는다.
     */
    readonly complete: boolean;
}

/**
 * `/[symbol]/financials`의 색인 판정. 페이지 본문의 분기를 같은 순서·같은 함수로 따른다.
 *
 * 1. ETF·지수(상품 종류와 `classifyAssetStrict`, 본문 `assetCategoryOf`의 자산 정보가 있을 때와 같은 판정) →
 *    본문은 `FinancialsNotApplicable` → noindex(확정).
 * 2. 프로필 degrade → 본문은 안내 화면 → noindex(불완전).
 * 3. 프로필 없음 → 본문은 404 → noindex(확정).
 * 4. 상품 종류를 읽지 못함(`loadPageInstrument`의 `settled`) → 펀드일 수 있다 → noindex(불완전).
 * 5. 재무 3표가 모두 빔(`isEmptyFinancialsSnapshot`) → 본문은 안내 화면 → noindex(불완전).
 * 6. 그 밖은 `hasIndexableFinancialStatements`(최소 데이터 기준)로 가른다.
 *
 * 프로필·스냅샷은 본문과 같은 캐시 키(`fundamental:profile`, `financials:*`)와 같은 `React.cache`
 * 인자(`getFinancialsSnapshot(symbol)`)로 읽어 한 요청에서 FMP 왕복이 늘지 않는다(CONVENTIONS CP-2).
 * Redis 쓰기는 하지 않는다 — 렌더 중 쓰기는 ISR을 동적으로 뒤집는다(스탬프는 프리웜 크론이 쓴다).
 */
export async function getFinancialsIndexability(
    symbol: string,
    assetInfo: AssetInfo
): Promise<FinancialsIndexability> {
    const { instrument, settled } = await loadPageInstrument(symbol, assetInfo);
    if (
        isFundKind(instrument?.kind) ||
        classifyAssetStrict(assetInfo.symbol, assetInfo.fmpSymbol) !== 'stock'
    ) {
        return { indexable: false, complete: true };
    }
    const { profile, degraded } = await getProfileResilient(symbol);
    if (degraded) return { indexable: false, complete: false };
    if (profile === null) return { indexable: false, complete: true };
    if (!settled) return { indexable: false, complete: false };
    const snapshot = await getFinancialsSnapshot(symbol);
    if (isEmptyFinancialsSnapshot(snapshot)) {
        return { indexable: false, complete: false };
    }
    return {
        indexable: hasIndexableFinancialStatements(snapshot),
        complete: true,
    };
}
