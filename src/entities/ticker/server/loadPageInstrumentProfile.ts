import 'server-only';
import type { AnalysisInstrument, KrxTickTable } from '@y0ngha/siglens-core';
import { isCuratedSymbol } from '@/entities/symbol-indexability/lib/isCuratedSymbol';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { isKrEquitySymbol } from '@/shared/config/marketProfile/registry';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { isDynamicServerError } from '@/shared/lib/isDynamicServerError';
import type { AssetInfo } from '@/shared/lib/types';
import {
    needsProviderEtfFlag,
    resolveInstrumentProfile,
} from '../lib/instrumentProfile';
import { resolveKrxTickTableStatic } from './resolveKrxTickTable';
import { resolveUsEtfFlagStatic } from './resolveUsEtfFlag';

/** 읽은 값과, 읽기가 답을 줬는지. 실패는 "모름"(프로필 없음)과 다르다. */
interface Reading<T> {
    readonly value: T | undefined;
    readonly settled: boolean;
}

async function listingOf(symbol: string): Promise<Reading<KrxTickTable>> {
    if (!isKrEquitySymbol(symbol)) return { value: undefined, settled: true };
    try {
        return {
            value: await resolveKrxTickTableStatic(symbol),
            settled: true,
        };
    } catch (error) {
        if (isDynamicServerError(error)) throw error;
        console.warn(
            '[loadPageInstrumentProfile] KRX listing read failed, omitting the instrument:',
            redactDbErrorForLog(error)
        );
        if (isCuratedSymbol(symbol)) await shortenRevalidateForRuntimeDegrade();
        return { value: undefined, settled: false };
    }
}

/**
 * 공급자의 ETF 여부. 읽지 못하면 이름 규칙만 쓰고 종류가 정해지지 않았다고 알린다. 여기서는 revalidate를 낮추지 않는다:
 * 레이아웃도 읽는 값이라, 낮추면 장애 동안 모든 종목의 모든 탭이 짧은 주기로 다시 생성된다. 종류에 따라 본문이 갈리는
 * 펀더멘털, 재무제표, 종합 페이지가 `settled`를 보고 직접 낮춘다.
 */
async function etfFlagOf(
    symbol: string,
    assetInfo: AssetInfo | null
): Promise<Reading<boolean>> {
    if (!needsProviderEtfFlag(symbol, assetInfo))
        return { value: undefined, settled: true };
    try {
        return {
            value: await resolveUsEtfFlagStatic(symbol, assetInfo.fmpSymbol),
            settled: true,
        };
    } catch (error) {
        if (isDynamicServerError(error)) throw error;
        console.warn(
            '[loadPageInstrumentProfile] ETF flag read failed, using the name rules:',
            redactDbErrorForLog(error)
        );
        return { value: undefined, settled: false };
    }
}

/** 상품 종류와 그 판정을 믿을 수 있는지. */
export interface PageInstrument {
    readonly instrument: AnalysisInstrument | undefined;
    /**
     * 종류를 정하는 읽기(상장 유형, 공급자의 ETF 여부)가 모두 답을 줬는가. `false`면 펀드를 회사로 봤을 수 있어, 종류로 본문이나
     * 색인이 갈리는 곳은 그 결과를 굳히지 않는다.
     */
    readonly settled: boolean;
}

/**
 * 종목 페이지(ISR 렌더)용 상품 종류. 페이지가 이미 읽은 자산 정보를 쓰고, 국내 상장 종목의 상장 유형
 * (`resolveKrxTickTableStatic`, 30일)과 이름으로 펀드인지 알 수 없는 미국 상장 종목의 FMP `isEtf`
 * (`resolveUsEtfFlagStatic`, 24시간)만 Next 데이터 캐시로 읽는다.
 *
 * 상장 유형을 읽지 못하면 종류는 `undefined`다. 페이지는 종류 없이 캐시를 읽고, 그 종목이 ETF면 미스가 된다. 그 렌더가 라우트
 * revalidate만큼 굳지 않도록 큐레이션 종목은 `getAssetInfoResilient`처럼 revalidate를 낮춘다. Next의 제어 흐름 오류는
 * 올린다.
 */
export async function loadPageInstrument(
    symbol: string,
    assetInfo: AssetInfo | null
): Promise<PageInstrument> {
    const [listing, isEtf] = await Promise.all([
        listingOf(symbol),
        etfFlagOf(symbol, assetInfo),
    ]);
    return {
        instrument: resolveInstrumentProfile(
            symbol,
            assetInfo,
            listing.value,
            isEtf.value
        ),
        settled: listing.settled && isEtf.settled,
    };
}

/** {@link loadPageInstrument}의 종류만. 종류가 안내와 캐시 키, 탭 줄에만 쓰이는 자리(레이아웃과 나머지 탭)용이다. */
export async function loadPageInstrumentProfile(
    symbol: string,
    assetInfo: AssetInfo | null
): Promise<AnalysisInstrument | undefined> {
    return (await loadPageInstrument(symbol, assetInfo)).instrument;
}
