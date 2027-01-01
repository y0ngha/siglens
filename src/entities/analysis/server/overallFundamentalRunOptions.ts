import 'server-only';
import type {
    AssetClass,
    SubmitOverallAnalysisOptions,
} from '@y0ngha/siglens-core';
import type { InstrumentKind } from '@/entities/ticker/lib/fundKind';
import { overallFundamentalAxisOption } from '../lib/overallFundamentalAxis';
import { quotePriceGetter } from './quotePriceGetter';

/** {@link overallFundamentalRunOptions}의 입력. */
interface OverallFundamentalRunInput {
    readonly symbol: string;
    /** 기술 축에 넘기는 상품 정보의 종류(`loadInstrumentProfile`). 읽지 못했으면 `undefined`. */
    readonly kind: InstrumentKind | undefined;
    readonly assetClass: AssetClass;
}

/**
 * 종합 분석을 만드는 두 경로(실행기, 프리웜)가 펀더멘털 축에 넘기는 core 옵션. 펀드는 축을 빼고, 코인은 core가 스스로 빼므로
 * 아무것도 싣지 않는다. 나머지(종류를 모르는 종목 포함)는 단독 펀더멘털 분석과 같은 현재가 getter를 넘긴다.
 */
export function overallFundamentalRunOptions({
    symbol,
    kind,
    assetClass,
}: OverallFundamentalRunInput): Pick<
    SubmitOverallAnalysisOptions,
    'skipFundamental' | 'fundamental'
> {
    if (assetClass === 'crypto') return {};
    const axis = overallFundamentalAxisOption(kind, assetClass);
    return axis.skipFundamental === true
        ? axis
        : { fundamental: { currentPrice: quotePriceGetter(symbol) } };
}
