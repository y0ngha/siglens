/**
 * 상위 보유 종목 표의 행 모델. 링크할 심볼을 고르는 일을 UI 밖으로 뺀다.
 */
import type { FundHolding } from '@/entities/fund-profile/model';
import { isCuratedSymbol } from '@/entities/symbol-indexability/lib/isCuratedSymbol';

/** 표 한 행. */
export interface FundHoldingRow {
    /** 행 키. 티커 없는 보유분이 여럿일 수 있어 순서를 쓴다. */
    readonly key: string;
    readonly ticker: string | null;
    /** 시그렌즈에 종목 화면이 있는 심볼. 없으면 티커를 글자로만 그린다. */
    readonly linkSymbol: string | null;
    readonly name: string | null;
    readonly weightPct: number;
}

/** 공급자는 미국 이중 상장 주식을 하이픈으로 쓴다(`BRK-B`). 우리 표기(`BRK.B`)도 함께 찾는다. */
function curatedSymbolOf(ticker: string | null): string | null {
    if (ticker === null) return null;
    const upper = ticker.toUpperCase();
    return (
        [upper, upper.replace(/-([A-Z])$/, '.$1')].find(isCuratedSymbol) ?? null
    );
}

/** 보유 종목을 표의 행으로 바꾼다. 링크 기준은 동종 업체 표(`buildPeerRows`)와 같은 큐레이션 목록이다. */
export function buildFundHoldingRows(
    holdings: readonly FundHolding[]
): FundHoldingRow[] {
    return holdings.map(({ symbol, name, weightPct }, index) => {
        const linkSymbol = curatedSymbolOf(symbol);
        return {
            key: `${index}-${symbol ?? name ?? ''}`,
            ticker: linkSymbol ?? symbol,
            linkSymbol,
            name,
            weightPct,
        };
    });
}
