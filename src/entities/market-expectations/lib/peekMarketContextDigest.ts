import {
    renderAnalysisMarketContext,
    type AnalysisMarketContext,
    type AnalysisMarketContextKind,
    type AssetClass,
    type Timeframe,
} from '@y0ngha/siglens-core';
import { createHash } from 'node:crypto';

const DIGEST_LENGTH = 12;

export interface PeekMarketContextDigestInput {
    readonly marketContext?: AnalysisMarketContext;
    readonly assetClass?: AssetClass;
    readonly kind: AnalysisMarketContextKind;
    readonly timeframe: Timeframe;
    readonly now: Date;
}

/**
 * 정적 peek 캐시 키에 넣을 시장 기대 지문. core가 프롬프트에 찍는 블록(= 분석 캐시 키 `:mctx=`의 재료)의 sha256 앞 12자리이고,
 * 맥락이 없거나 블록이 비면 빈 문자열이다. 맥락이 바뀌면 키가 바뀌어 옛 null·옛 항목을 내주지 않는다. core가 확률을 5%p로 묶어
 * 찍으므로 값이 조금 움직여도 지문은 같다.
 */
export function peekMarketContextDigest(
    input: PeekMarketContextDigestInput
): string {
    if (input.marketContext === undefined) return '';
    const block = renderAnalysisMarketContext(input.marketContext, {
        kind: input.kind,
        now: input.now,
        timeframe: input.timeframe,
        assetClass: input.assetClass ?? 'equity',
    });
    if (block === '') return '';
    return createHash('sha256')
        .update(block)
        .digest('hex')
        .slice(0, DIGEST_LENGTH);
}
