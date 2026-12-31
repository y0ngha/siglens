import 'server-only';
import type { AnalysisInstrument, KrxTickTable } from '@y0ngha/siglens-core';
import { marketProfileForAssetInfo } from '@/entities/ticker/lib/resolveMarketProfile';
import { loadInstrumentProfile } from '@/entities/ticker/server/loadInstrumentProfile';
import {
    type AssetLookup,
    resolveAssetLookup,
} from '@/entities/ticker/server/resolveAssetInfo';
import { resolveKrxTickTable } from '@/entities/ticker/server/resolveKrxTickTable';
import type { ToolExecutor } from '@/features/agent-tools/model';
import { boundedStep } from '@/features/agent-tools/server/boundedStep';
import {
    ETF_PROFILE_NOTES,
    ETF_WEIGHTS_MAX,
    GET_ETF_PROFILE_TOOL,
} from '@/features/agent-tools/spec/getEtfProfile';
import {
    type FmpEtfProfile,
    type FmpWeight,
    getFmpEtfProfile,
} from '@/shared/api/fmp/etfProfileClient';
import {
    getYahooTopHoldings,
    type YahooAssetMix,
    type YahooFundHoldings,
} from '@/shared/api/yahoo/yahooTopHoldingsSource';
import { isKrEquitySymbol } from '@/shared/config/marketProfile/registry';
import { MS_PER_SECOND } from '@/shared/config/time';

/**
 * 시간 예산(SERVER.md#CC-7): 미국 상장은 이름 5초 + 프로필과 상품 종류(함께) 15초 + 보유 종목 8초 = 28초, 한국 상장은 이름
 * 5초 + 상장 유형 8초 + 상품 종류 4초 + 보유 종목 8초 = 25초로 core 도구 제한(30초) 안이다. 넘긴 읽기는 뒤에서 마저 돌아
 * 캐시를 채운다.
 */
const NAME_TIMEOUT_MS = 5 * MS_PER_SECOND;
const PROFILE_TIMEOUT_MS = 15 * MS_PER_SECOND;
const HOLDINGS_TIMEOUT_MS = 8 * MS_PER_SECOND;
const LISTING_TIMEOUT_MS = 8 * MS_PER_SECOND;
const KOREAN_KIND_TIMEOUT_MS = 4 * MS_PER_SECOND;

/** 공급자가 보통 주는 상위 목록의 길이. 더 오더라도 결과가 길어지지 않게 여기서 끊는다. */
const HOLDINGS_MAX = 10;
/** 운용사 설명문의 최대 글자 수(코드 포인트). 추종 지수와 목적은 앞쪽 문장에 있고, 뒤는 결과 크기만 키운다. */
const DESCRIPTION_MAX_CHARS = 600;

/** 공급자가 주식이 아닌 보유분(금, 채권, 스왑, 현금)을 한데 묶는 섹터 이름. */
const CASH_SECTOR = 'Cash & Others';
/** 주식 업종이 아닌 섹터 이름. 국채는 `Government`로 온다. */
const NON_STOCK_SECTORS: ReadonlySet<string> = new Set([
    CASH_SECTOR,
    'Government',
]);
/** 업종 비중의 합이 이만큼은 되어야 주식을 담은 펀드로 본다. 원자재·채권 펀드에 섞인 작은 몫을 거른다. */
const STOCK_SECTORS_PCT = 10;
/** 이 비중부터는 섹터 목록이 펀드의 내용을 말해 주지 않는다. */
const CASH_ONLY_PCT = 95;
const STOCK_CLASS_RE = /equity|stock/i;
/** 이 비중부터는 섹터 목록이 설명할 주식이 있다. */
const STOCK_PART_PCT = 1;

const FUND_KINDS: ReadonlySet<AnalysisInstrument['kind']> = new Set([
    'etf',
    'leveraged_etf',
    'inverse_etf',
    'etn',
]);

/** 읽기에 실패했거나 시간을 넘겼다. "없음"(`null`)과 가른다. */
const FAILED = 'failed';
type Failed = typeof FAILED;

const orFailed = <T>(
    step: string,
    load: () => Promise<T>,
    timeoutMs: number
): Promise<T | Failed> =>
    boundedStep<T | Failed>(
        GET_ETF_PROFILE_TOOL,
        step,
        load,
        timeoutMs,
        FAILED
    );

interface Fund {
    symbol: string;
    name: string | null;
    isKorean: boolean;
    /** 이름에서 읽은 상품 종류. 이름을 읽지 못했으면 `undefined`. */
    instrument: AnalysisInstrument | undefined;
    /** 공급자 프로필. 한국 상장이거나 공급자에 없으면 `null`. */
    profile: FmpEtfProfile | null;
}

type FundLookup =
    | { ok: true; fund: Fund }
    | { ok: false; reason: 'not_etf' | 'unknown_symbol' | 'provider_failed' };

/** 한국 상장: 펀드인지는 상장 유형(호가표)이 정한다. FMP는 한국 상장 종목을 다루지 않아 묻지 않는다. */
async function lookUpKoreanFund(
    symbol: string,
    { asset }: AssetLookup
): Promise<FundLookup> {
    const tickTable = await orFailed<KrxTickTable>(
        'listing type',
        () => resolveKrxTickTable(symbol),
        LISTING_TIMEOUT_MS
    );
    if (tickTable === FAILED) return { ok: false, reason: 'provider_failed' };
    if (tickTable === 'share') return { ok: false, reason: 'not_etf' };
    const instrument = await orFailed(
        'instrument kind',
        () => loadInstrumentProfile(symbol, tickTable),
        KOREAN_KIND_TIMEOUT_MS
    );
    return {
        ok: true,
        fund: {
            symbol,
            name: asset?.koreanName ?? asset?.name ?? null,
            isKorean: true,
            instrument: instrument === FAILED ? undefined : instrument,
            profile: null,
        },
    };
}

/**
 * 미국 상장: ETF인지는 FMP의 답(`etf/info`)이 정한다. FMP가 모르더라도 이름이 펀드라고 말하면 ETF가 아니라고 하지 않고 빈
 * 프로필로 낸다.
 */
async function lookUpUsFund(
    symbol: string,
    { asset, lookupFailed }: AssetLookup
): Promise<FundLookup> {
    const [profile, instrument] = await Promise.all([
        orFailed(
            'etf profile',
            () => getFmpEtfProfile(asset?.fmpSymbol ?? symbol),
            PROFILE_TIMEOUT_MS
        ),
        orFailed(
            'instrument kind',
            () => loadInstrumentProfile(symbol, undefined),
            PROFILE_TIMEOUT_MS
        ),
    ]);
    if (profile === FAILED) return { ok: false, reason: 'provider_failed' };
    const kind = instrument === FAILED ? undefined : instrument;
    if (profile === null && !isStructureKnown(kind))
        return {
            ok: false,
            reason:
                asset === null && !lookupFailed ? 'unknown_symbol' : 'not_etf',
        };
    return {
        ok: true,
        fund: {
            symbol,
            name: profile?.name ?? asset?.name ?? null,
            isKorean: false,
            instrument: kind,
            profile,
        },
    };
}

async function lookUpFund(symbol: string): Promise<FundLookup> {
    const named = await orFailed(
        'asset name',
        () => resolveAssetLookup(symbol, GET_ETF_PROFILE_TOOL),
        NAME_TIMEOUT_MS
    );
    const lookup: AssetLookup =
        named === FAILED ? { asset: null, lookupFailed: true } : named;
    if (isKrEquitySymbol(symbol)) return lookUpKoreanFund(symbol, lookup);
    if (
        lookup.asset !== null &&
        marketProfileForAssetInfo(lookup.asset) === 'crypto'
    )
        return { ok: false, reason: 'not_etf' };
    return lookUpUsFund(symbol, lookup);
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

const topWeights = (weights: readonly FmpWeight[] | null) =>
    weights === null
        ? null
        : weights.slice(0, ETF_WEIGHTS_MAX).map(({ name, weightPct }) => ({
              name,
              weightPct: round2(weightPct),
          }));

const omittedCount = (weights: readonly FmpWeight[] | null): number =>
    Math.max((weights?.length ?? 0) - ETF_WEIGHTS_MAX, 0);

const stockSectorsPct = (weights: readonly FmpWeight[] | null): number =>
    (weights ?? [])
        .filter(({ name }) => !NON_STOCK_SECTORS.has(name))
        .reduce((sum, { weightPct }) => sum + weightPct, 0);

/**
 * 주식이 아니라 금, 채권, 코인, 선물, 스왑으로 노출을 얻는 펀드인가. 공급자는 그런 보유분을 섹터 `Cash & Others`로 묶고 보유
 * 종목을 비워 두므로, 그 목록을 그대로 내면 "현금만 든 펀드"로 읽힌다. 주식 몫이 있는 혼합형은 섹터 목록이 뜻이 있어 여기 들지
 * 않는다.
 */
function isOutsideStocks(
    profile: FmpEtfProfile,
    assetMix: YahooAssetMix | null
): boolean {
    const { assetClass, holdingsCount, sectorWeights } = profile;
    const cashPct =
        sectorWeights?.find(({ name }) => name === CASH_SECTOR)?.weightPct ?? 0;
    if (cashPct >= CASH_ONLY_PCT) return true;
    if (assetMix !== null) {
        if (assetMix.stockPct >= STOCK_PART_PCT) return false;
        // 주식 하락에 건 펀드는 스왑으로 노출을 얻는다.
        if (assetMix.stockPct < 0) return true;
    } else if (stockSectorsPct(sectorWeights) >= STOCK_SECTORS_PCT) {
        // 자산군 이름만으로는 모른다: 부동산 주식 펀드의 자산군은 `Real Estate`로 온다.
        return false;
    }
    if (assetClass !== null) return !STOCK_CLASS_RE.test(assetClass);
    return holdingsCount === 0;
}

function clip(text: string | null): string | null {
    if (text === null) return null;
    const chars = Array.from(text);
    return chars.length > DESCRIPTION_MAX_CHARS
        ? `${chars.slice(0, DESCRIPTION_MAX_CHARS - 1).join('')}…`
        : text;
}

/** 이름에서 상품 구조를 읽었는가. 공급자는 ETF라는데 이름은 회사처럼 읽히면(`stock`) 배수와 방향도 모르는 것이다. */
const isStructureKnown = (
    instrument: AnalysisInstrument | undefined
): instrument is AnalysisInstrument =>
    instrument !== undefined && FUND_KINDS.has(instrument.kind);

const isDailyReset = (instrument: AnalysisInstrument | undefined): boolean =>
    instrument?.leverage !== undefined ||
    instrument?.kind === 'leveraged_etf' ||
    instrument?.kind === 'inverse_etf';

const isInverse = (instrument: AnalysisInstrument): boolean =>
    instrument.kind === 'inverse_etf' || (instrument.leverage ?? 0) < 0;

function notesFor(
    fund: Fund,
    funds: YahooFundHoldings | null,
    outsideStocks: boolean
): string[] {
    const { instrument, profile, isKorean } = fund;
    const dailyReset = isDailyReset(instrument);
    const missingWeights =
        profile === null
            ? []
            : (['sectorWeights', 'countryWeights'] as const).filter(
                  field =>
                      profile[field] === null &&
                      !(outsideStocks && field === 'sectorWeights')
              );
    const notes: (string | false)[] = [
        dailyReset && ETF_PROFILE_NOTES.dailyReset,
        dailyReset &&
            instrument?.leverage === undefined &&
            ETF_PROFILE_NOTES.multipleUnknown,
        dailyReset && funds !== null && ETF_PROFILE_NOTES.directHoldings,
        outsideStocks && ETF_PROFILE_NOTES.notStocks,
        !isStructureKnown(instrument) && ETF_PROFILE_NOTES.structureUnknown,
        isKorean && ETF_PROFILE_NOTES.koreanFund,
        !isKorean && profile === null && ETF_PROFILE_NOTES.profileMissing,
        missingWeights.length > 0 &&
            ETF_PROFILE_NOTES.weightsMissing(missingWeights),
        funds === null && ETF_PROFILE_NOTES.holdingsMissing,
    ];
    return notes.filter(note => note !== false);
}

/**
 * ETF·ETN의 구성과 구조: 운용사, 보수, 규모, 섹터·국가 비중(FMP), 상위 보유 종목과 자산 구성(Yahoo), 배수와 방향(이름에서 읽는
 * `resolveInstrumentProfile`). 못 읽은 값은 `null`로 두고 `notes`가 무엇을 못 읽었는지 말한다.
 */
export const getEtfProfileTool: ToolExecutor = async (args, _ctx, runtime) => {
    const symbol = String(args.symbol).toUpperCase();
    const lookup = await lookUpFund(symbol);
    if (!lookup.ok) return { symbol, available: false, reason: lookup.reason };
    const { fund } = lookup;
    const { instrument, profile } = fund;
    // Yahoo는 재배포 약관이 없는 비공식 소스라 공개 API 경로에서는 부르지 않는다.
    const loaded =
        runtime.allowUnofficialSources === false
            ? null
            : await orFailed(
                  'top holdings',
                  () => getYahooTopHoldings(symbol),
                  HOLDINGS_TIMEOUT_MS
              );
    const funds = loaded === FAILED ? null : loaded;
    const outsideStocks =
        profile !== null && isOutsideStocks(profile, funds?.assetMix ?? null);
    const sectorWeights = outsideStocks
        ? null
        : (profile?.sectorWeights ?? null);
    const countryWeights = profile?.countryWeights ?? null;
    const sectorsOmitted = omittedCount(sectorWeights);
    const countriesOmitted = omittedCount(countryWeights);
    return {
        asOf: new Date().toISOString(),
        source: 'market data provider and Yahoo Finance fund data',
        symbol,
        name: fund.name,
        kind: isStructureKnown(instrument) ? instrument.kind : 'etf',
        issuer: profile?.issuer ?? null,
        expenseRatioPct: profile?.expenseRatioPct ?? null,
        aum: profile?.aum ?? null,
        nav: profile?.nav ?? null,
        navCurrency: profile?.navCurrency ?? null,
        inceptionDate: profile?.inceptionDate ?? null,
        assetClass: profile?.assetClass ?? null,
        holdingsCount: profile?.holdingsCount ?? null,
        leverage: instrument?.leverage ?? null,
        inverse: isStructureKnown(instrument) ? isInverse(instrument) : null,
        tracks: instrument?.tracks ?? null,
        description: clip(profile?.description ?? null),
        assetMix: funds?.assetMix ?? null,
        // 섹터 목록이 이 펀드를 설명하지 못하면 `null`(못 읽음)이 아니라 필드째 뺀다. 이유는 `notes`가 말한다.
        ...(outsideStocks ? {} : { sectorWeights: topWeights(sectorWeights) }),
        ...(sectorsOmitted > 0 ? { sectorsOmitted } : {}),
        countryWeights: topWeights(countryWeights),
        ...(countriesOmitted > 0 ? { countriesOmitted } : {}),
        topHoldings: funds?.holdings.slice(0, HOLDINGS_MAX) ?? null,
        profileUpdatedAt: profile?.updatedAt ?? null,
        notes: notesFor(fund, funds, outsideStocks),
    };
};
