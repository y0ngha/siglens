import 'server-only';
import type { AnalysisInstrument, KrxTickTable } from '@y0ngha/siglens-core';
import { isCuratedSymbol } from '@/entities/symbol-indexability/lib/isCuratedSymbol';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { isKrEquitySymbol } from '@/shared/config/marketProfile/registry';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { isDynamicServerError } from '@/shared/lib/isDynamicServerError';
import type { AssetInfo } from '@/shared/lib/types';
import { resolveInstrumentProfile } from '../lib/instrumentProfile';
import { resolveKrxTickTableStatic } from './resolveKrxTickTable';

async function listingOf(symbol: string): Promise<KrxTickTable | undefined> {
    if (!isKrEquitySymbol(symbol)) return undefined;
    try {
        return await resolveKrxTickTableStatic(symbol);
    } catch (error) {
        if (isDynamicServerError(error)) throw error;
        console.warn(
            '[loadPageInstrumentProfile] KRX listing read failed, omitting the instrument:',
            redactDbErrorForLog(error)
        );
        if (isCuratedSymbol(symbol)) await shortenRevalidateForRuntimeDegrade();
        return undefined;
    }
}

/**
 * 종목 페이지(ISR 렌더)용 상품 종류. 페이지가 이미 읽은 자산 정보를 쓰고, 국내 상장 종목의 상장 유형만 Next 데이터 캐시로
 * 읽는다(`resolveKrxTickTableStatic`, 30일). 다른 시장은 I/O가 없다.
 *
 * 상장 유형을 읽지 못하면 `undefined`다. 페이지는 종류 없이 캐시를 읽고, 그 종목이 ETF면 미스가 된다. 그 렌더가 라우트
 * revalidate만큼 굳지 않도록 큐레이션 종목은 `getAssetInfoResilient`처럼 revalidate를 낮춘다. Next의 제어 흐름 오류는
 * 올린다.
 */
export async function loadPageInstrumentProfile(
    symbol: string,
    assetInfo: AssetInfo | null
): Promise<AnalysisInstrument | undefined> {
    return resolveInstrumentProfile(symbol, assetInfo, await listingOf(symbol));
}
