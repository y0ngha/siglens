import 'server-only';
import { fetchExternalJson } from '@/shared/api/externalFetch';
import {
    externalFail,
    externalOk,
    type ExternalResult,
} from '@/shared/api/externalResult';
import { parseNumeric, parseText } from '@/shared/api/externalValues';
import { OFFLINE_BUILD_SERVICE } from '@/shared/api/offlineBuild';
import { isRecord } from '@/shared/lib/isRecord';

const BINANCE_URL = 'https://fapi.binance.com/fapi/v1/premiumIndex';
const OKX_URL = 'https://www.okx.com/api/v5/public/funding-rate';

const ASSET_PATTERN = /^[A-Z0-9]{2,10}$/;

export type FundingSource = 'binance' | 'okx';

export interface FundingRate {
    /** 기초자산(`BTC`). */
    readonly asset: string;
    readonly source: FundingSource;
    /** 거래소 상품 이름(`BTCUSDT`, `BTC-USDT-SWAP`). */
    readonly symbol: string;
    /** 다음 정산 때 적용될 펀딩비(소수, 8시간 단위). 0.0001 = 0.01%. */
    readonly rate: number;
    /** 다음 정산 시각 epoch ms. */
    readonly nextFundingTime: number | null;
    /** 응답 시각 epoch ms. */
    readonly asOf: number;
}

export interface FundingRates {
    readonly rates: readonly FundingRate[];
    /** 두 거래소 모두에서 못 받은 자산. */
    readonly missing: readonly string[];
}

/** Binance `premiumIndex?symbol=` → 펀딩비. `lastFundingRate`는 "마지막으로 정산된" 값이 아니라 현재 구간 값이다. */
export function mapBinanceFunding(
    asset: string,
    body: unknown
): FundingRate | null {
    if (!isRecord(body)) return null;
    const symbol = parseText(body.symbol);
    const rate = parseNumeric(body.lastFundingRate);
    const asOf = parseNumeric(body.time);
    if (symbol === null || rate === null || asOf === null) return null;
    return {
        asset,
        source: 'binance',
        symbol,
        rate,
        nextFundingTime: parseNumeric(body.nextFundingTime),
        asOf,
    };
}

/** OKX `public/funding-rate` → 펀딩비. `code`가 `"0"`이 아니면 오류 본문이다. */
export function mapOkxFunding(
    asset: string,
    body: unknown
): FundingRate | null {
    if (!isRecord(body) || body.code !== '0' || !Array.isArray(body.data)) {
        return null;
    }
    const row: unknown = body.data[0];
    if (!isRecord(row)) return null;
    const symbol = parseText(row.instId);
    const rate = parseNumeric(row.fundingRate);
    const asOf = parseNumeric(row.ts);
    if (symbol === null || rate === null || asOf === null) return null;
    return {
        asset,
        source: 'okx',
        symbol,
        rate,
        nextFundingTime: parseNumeric(row.nextFundingTime),
        asOf,
    };
}

async function fetchBinance(asset: string): Promise<FundingRate | null> {
    const body = await fetchExternalJson({
        service: OFFLINE_BUILD_SERVICE.PERP_FUNDING,
        url: `${BINANCE_URL}?symbol=${asset}USDT`,
    });
    return body.ok ? mapBinanceFunding(asset, body.data) : null;
}

async function fetchOkx(asset: string): Promise<FundingRate | null> {
    const body = await fetchExternalJson({
        service: OFFLINE_BUILD_SERVICE.PERP_FUNDING,
        url: `${OKX_URL}?instId=${asset}-USDT-SWAP`,
    });
    return body.ok ? mapOkxFunding(asset, body.data) : null;
}

/** Binance가 막히거나(미국 IP 451) 비면 OKX로 내려간다. */
async function fetchAssetFunding(asset: string): Promise<FundingRate | null> {
    return (await fetchBinance(asset)) ?? (await fetchOkx(asset));
}

/**
 * 자산마다 Binance 무기한 선물 펀딩비를 받고, 실패하면 OKX로 대신한다. 일부 자산만 받아도 성공이다
 * (`missing`에 이름이 남는다). 하나도 못 받으면 `http`다 — 두 거래소의 사유를 합치지 않는다.
 */
export async function fetchFundingRates(
    assets: readonly string[]
): Promise<ExternalResult<FundingRates>> {
    if (assets.length === 0 || !assets.every(a => ASSET_PATTERN.test(a))) {
        return externalFail('parse');
    }
    const results = await Promise.all(assets.map(fetchAssetFunding));
    const rates = results.flatMap((rate): FundingRate[] =>
        rate === null ? [] : [rate]
    );
    if (rates.length === 0) return externalFail('http');
    const found = new Set(rates.map(rate => rate.asset));
    return externalOk({
        rates,
        missing: assets.filter(asset => !found.has(asset)),
    });
}
