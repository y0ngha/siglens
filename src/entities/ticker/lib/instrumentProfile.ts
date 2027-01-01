import type { AnalysisInstrument, KrxTickTable } from '@y0ngha/siglens-core';
import {
    isKrEquitySymbol,
    marketProfileOf,
} from '@/shared/config/marketProfile/registry';
import type { AssetInfo } from '@/shared/lib/types';
import { classifyAsset, classifyAssetStrict } from './assetClassification';
import { isFundKind } from './fundKind';

/** ETN 유형어. */
const ETN_WORD_RE = /\bETNs?\b|\bExchange[- ]Traded Notes?\b/i;

/** 미국 상장 이름에 있으면 펀드로 보는 유형어. `Trust`만으로는 리츠와 가를 수 없어 넣지 않는다. */
const FUND_WORD_RE = /\bETFs?\b|\bFund,? L\.?P\.?$|\bCurrencyShares\b/i;

/** 회사가 아니라 상품 이름에만 쓰이는 미국 운용 브랜드. */
const FUND_BRANDS =
    'iShares|SPDR|ProShares|Direxion|MicroSectors|GraniteShares|T-REX|YieldMax|Tradr';
const FUND_BRAND_RE = new RegExp(`^(?:${FUND_BRANDS})\\b`, 'i');

/** 회사명 끝말. 유형어나 브랜드가 들어간 회사(`Direxion Holdings Corp.`)를 걸러 낸다. */
const COMPANY_SUFFIX_RE =
    /\b(?:Corp|Corporation|Inc|Incorporated|Ltd|Limited|Co|Company|PLC)\.?$/i;

/** `3X`, `-1x`, `1.5X`, `2배`. `10X`처럼 큰 수나 `0.5X`는 읽지 않고, `배당`·`배터리`의 `배`도 배수가 아니다. */
const MULTIPLE_RE =
    /(?<![\d.])((?<=^|[\s(])[-−])?([1-5](?:\.\d{1,2})?)\s?(?:[xX](?![A-Za-z0-9])|배(?!당|터리))/g;

/** 만기·듀레이션을 말하는 `Short`. 방향이 아니다(`VIX Short-Term Futures`, `Ultra-Short Income`). */
const SHORT_MATURITY_RE =
    /\bUltra[- ]Short\b|\bShort[- ](?:Term|Duration|Maturity|Dated)\b|숏\s?텀/gi;

/** 레버리지 론(대출)은 레버리지 상품이 아니다. */
const LEVERAGED_LOAN_RE = /\bLeveraged Loans?\b|레버리지\s?론/gi;

const INVERSE_RE = /\b(?:Inverse|Bear)\b|인버스|곱버스/i;
/** ProShares의 역방향 상품명이라 미국 상장에만 쓴다. 국내 상장의 영문명에서는 초단기 채권(`Ultrashort-Term Bond`)을 말한다. */
const US_INVERSE_RE = /\bUltraShort\b/i;
const LEVERAGED_RE = /\b(?:Leveraged?|Bull)\b|레버리지/i;
const LONG_SIDE_RE = /\bLong\b|롱/i;
const SHORT_SIDE_RE = /\bShort\b|숏/i;

/** ProShares만 배수나 `Daily` 없이 `Ultra`·`UltraPro`·`UltraShort`·`Short`를 일일 배수 상품명으로 쓴다. */
const PROSHARES_RE = /^ProShares\b/i;
const PROSHARES_ULTRA_RE = /\bUltra(?:Pro)?\b/i;

const DAILY_RE = /\bDaily\b/i;
/** 배수를 매일이 아니라 주·달·분기마다 다시 맞추는 상품. ETRACS의 배수 노트는 분기마다 맞추면서 이름에 적지 않는다. */
const SLOWER_RESET_RE = /\b(?:Weekly|Monthly|Quarterly)\b|^ETRACS\b/i;

/** 이름에 적힌 배수. */
interface Multiple {
    /** 서로 다른 크기가 둘 이상이면 어느 쪽이 이 상품의 것인지 알 수 없어 `null`이다. */
    readonly size: number | null;
    readonly negative: boolean;
}

function statedMultiple(text: string): Multiple | null {
    const found = [...text.matchAll(MULTIPLE_RE)];
    const [size, ...others] = new Set(found.map(match => Number(match[2])));
    if (size === undefined) return null;
    return {
        size: others.length === 0 ? size : null,
        negative: found.some(match => match[1] !== undefined),
    };
}

type Direction = 'inverse' | 'leveraged' | null;

/**
 * 매일 수익률을 다시 맞추는 상품의 방향. 그런 상품이라고 이름이 말하지 않으면 `null`이다. 방향어만으로는 모자란다
 * (`Equity Bear ETF`는 공매도 전략이다). 배수, `Daily`, ProShares의 명명 규칙, 국내 상장 상품의 방향어 중 하나가 있어야
 * 한다. 매수와 매도를 함께 말하는 롱숏 펀드와 더 드물게 맞추는 상품은 `null`이다.
 */
function directionOf(
    name: string,
    multiple: Multiple | null,
    isKr: boolean
): Direction {
    const text = name
        .replace(SHORT_MATURITY_RE, ' ')
        .replace(LEVERAGED_LOAN_RE, ' ');
    const isInverse =
        INVERSE_RE.test(text) || (!isKr && US_INVERSE_RE.test(text));
    const isLeveraged = LEVERAGED_RE.test(text);
    const isShortSide = SHORT_SIDE_RE.test(text);
    const isProShares = PROSHARES_RE.test(name);
    const isDaily = DAILY_RE.test(name);

    if (isShortSide && LONG_SIDE_RE.test(text)) return null;
    if (SLOWER_RESET_RE.test(name) && !isDaily) return null;
    const isDailyReset =
        multiple !== null ||
        isDaily ||
        isProShares ||
        (isKr && (isInverse || isLeveraged));
    if (!isDailyReset) return null;

    if (isInverse || isShortSide || multiple?.negative === true)
        return 'inverse';
    if (multiple !== null) return multiple.size === 1 ? null : 'leveraged';
    return isLeveraged || (isProShares && PROSHARES_ULTRA_RE.test(text))
        ? 'leveraged'
        : null;
}

/** 이름에서 브랜드와 상품 유형어를 지우고 남은 말이 이 표의 말과 정확히 같을 때만 추종 대상으로 쓴다(`S&P 500 Equal Weight`는 S&P 500이 아니다). */
const TRACKED: readonly (readonly [RegExp, string])[] = [
    [/^(?:미국)?S&P ?500$/i, 'S&P 500'],
    [/^(?:NASDAQ[- ]?100|(?:미국)?나스닥100)$/i, 'NASDAQ-100'],
    [/^Russell 2000$/i, 'Russell 2000'],
    [/^(?:NYSE )?FANG\+$/i, 'NYSE FANG+'],
    [/^(?:KOSDAQ ?150|코스닥150)$/i, 'KOSDAQ 150'],
    [/^(?:KOSPI ?200|코스피200)$/i, 'KOSPI 200'],
    [/^20\+ Year Treasury(?: Bond)?$/i, '20+ year US Treasury bonds'],
    [/^Gold$/i, 'Gold'],
    [/^Silver$/i, 'Silver'],
    [/^Bitcoin$/i, 'Bitcoin'],
];

/** 추종 대상을 읽기 전에 지우는 운용사. 자신이 상장사라 펀드 표지는 아닌 곳을 더한다. */
const SPONSOR_RE = new RegExp(`^(?:${FUND_BRANDS}|Invesco|Vanguard)\\s+`, 'i');
/** 국내 상품명은 `<브랜드> <기초지수>`다. 펀드임을 상장 정보로 아는 이름에만 쓴다. */
const LEADING_WORD_RE = /^\S+\s+/;
const PRODUCT_WORDS_RE =
    /\b(?:ETFs?|ETNs?|Trust|Shares|Fund|Daily|Index|Strategy|Leveraged?|Inverse|Bull|Bear|UltraShort|UltraPro|Ultra|Short|Long)\b|선물|레버리지|인버스|곱버스/gi;

/** 이름이 지수나 자산을 그대로 말할 때만 그 이름. */
function trackedIn(name: string, isKr: boolean): string | undefined {
    const rest = name
        .trim()
        .replace(isKr ? LEADING_WORD_RE : SPONSOR_RE, '')
        .replace(MULTIPLE_RE, ' ')
        .replace(PRODUCT_WORDS_RE, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return TRACKED.find(([pattern]) => pattern.test(rest))?.[1];
}

/** 미국 상장 상품인가를 이름으로 정한다. 국내 상장은 상장 정보로 알므로 부르지 않는다. */
function isUsFund(symbol: string, name: string, fmpSymbol?: string): boolean {
    // 큐레이션 목록을 먼저 본다. 이름이 회사처럼 끝나는 폐쇄형 펀드도 목록에 있으면 펀드다.
    if (classifyAsset(symbol, fmpSymbol) === 'etf') return true;
    if (COMPANY_SUFFIX_RE.test(name)) return false;
    return (
        classifyAsset(symbol, fmpSymbol, name) === 'etf' ||
        FUND_WORD_RE.test(name) ||
        ETN_WORD_RE.test(name) ||
        FUND_BRAND_RE.test(name)
    );
}

/** `values`의 첫 값. 없으면 `null`이다. */
function firstOf<T>(values: readonly (T | null | undefined)[]): T | null {
    return values.find(value => value !== null && value !== undefined) ?? null;
}

/**
 * 펀드로 확정된 상품의 종류·배수·추종 대상. 배수와 추종 대상은 앞의 이름이 말한 값을 쓴다. 방향은 한 이름이라도 역방향이라고
 * 하면 역방향이다. 방향어가 없는 이름은 배수만 보고 정방향으로 읽히기 때문이다.
 */
function fundInstrument(
    names: readonly string[],
    isKr: boolean
): AnalysisInstrument {
    const multiple = firstOf(names.map(statedMultiple));
    const directions = names.map(name => directionOf(name, multiple, isKr));
    const direction = directions.includes('inverse')
        ? 'inverse'
        : firstOf(directions);
    const tracks = firstOf(names.map(name => trackedIn(name, isKr)));
    const tracked = tracks === null ? {} : { tracks };
    const isEtn = names.some(name => ETN_WORD_RE.test(name));
    if (direction === null) return { kind: isEtn ? 'etn' : 'etf', ...tracked };

    const directionalKind =
        direction === 'inverse' ? 'inverse_etf' : 'leveraged_etf';
    const size = multiple?.size ?? null;
    if (size === null) return { kind: directionalKind, ...tracked };
    return {
        kind: isEtn ? 'etn' : directionalKind,
        leverage: direction === 'inverse' ? -size : size,
        ...tracked,
    };
}

/**
 * 공급자의 ETF 여부(`resolveUsEtfFlag`)를 물어야 종류가 정해지는 종목인가. 미국 상장이고 이름 규칙이 펀드라고 하지 않을 때만
 * 그렇다. 국내 상장은 상장 유형이 정하고, 코인과 지수(`^`)는 펀드가 아니며, 이름이 이미 펀드라고 하면 공급자 값이 결과를
 * 바꾸지 않는다.
 */
export function needsProviderEtfFlag(
    symbol: string,
    assetInfo: AssetInfo | null
): assetInfo is AssetInfo {
    if (assetInfo === null || isKrEquitySymbol(symbol)) return false;
    if ([symbol, assetInfo.fmpSymbol].some(s => s?.startsWith('^')))
        return false;
    const kind = resolveInstrumentProfile(symbol, assetInfo, undefined)?.kind;
    return kind !== 'crypto' && !isFundKind(kind);
}

/**
 * 종목이 어떤 상품인지 정한다. 결과는 core의 `instrument` 입력 그대로다. `kind`가 분석 캐시 키에 들어가므로 펀드인지는
 * 시장마다 늦게 바뀌지 않는 근거 하나로 정한다.
 *
 * - **미국 상장**: 영문 `name`만 읽는다. 한글명은 나중에 채워지는 번역이고 브랜드와 유형어를 자주 잃는다. 공급자가 ETF라고
 *   하면(`providerIsEtf`) 이름이 회사처럼 읽혀도 펀드다. 공급자 값은 펀드를 더하기만 하고 빼지 않는다.
 * - **국내 상장**: 펀드인지는 이름이 아니라 상장 유형(`krxTickTable`)이 정한다. `share`면 이름이 무엇이든 `stock`, `etp`면
 *   펀드다. 이름(영문, 한글 순)에서는 ETN 여부, 방향, 배수, 추종 대상만 읽는다. 그래서 이 중 하나가 한 이름에만 적힌
 *   상품은 그 이름이 저장될 때 값이 바뀔 수 있다. ETN 여부, 방향, 배수는 `kind`(캐시 키)까지 바꾸고 추종 대상은 `tracks`만
 *   바꾼다. 읽을 이름이 아직 없으면 `etf`다. 유형을 모르면(`undefined`) 종류도 모르는 것이다.
 * - **코인**: `marketProfile`로 안다(심볼 모양으로는 가를 수 없다).
 *
 * 이름이 티커와 같으면(이름을 읽지 못한 폴백, `getAssetInfoResilient`) 읽을 이름이 없는 것으로 본다. 이때 상장 유형으로 아는
 * 국내 상장, 편집해 둔 ETF 목록의 티커(`classifyAssetStrict`, 탭 목록과 같은 근거), 공급자가 ETF라고 한 종목은 배수와 방향을
 * 모르는 `etf`이고, 그 밖에는 `undefined`다. 티커 모양으로 종류를 추측하지 않는다.
 *
 * - 확실하지 않으면 `stock`이나 배수 없는 `etf`·`etn`이다. 방향은 매일 다시 맞추는 상품이라고 이름이 말할 때만 낸다
 *   (`directionOf`). core가 그 종류에 일일 재조정 문장과 경고를 붙이기 때문이다.
 * - 배수는 이름에 숫자로 적혀 있을 때만 싣는다. `KODEX 레버리지`나 `ProShares UltraPro QQQ`는 방향은 알지만 이름에
 *   숫자가 없어 `leverage`가 없다. 역방향 상품의 `leverage`는 음수다.
 * - 방향이 있는 ETN은 배수를 알면 `etn`, 모르면 `leveraged_etf`·`inverse_etf`다. core는 배수 없는 `etn`에 일일
 *   재조정 문장과 경고를 붙이지 않으므로, 발행사 신용 위험 문장보다 그 경고를 택한 것이다.
 * - `tracks`는 이름이 지수나 자산을 그대로 말할 때만 싣는다.
 * - 지수(`^`)는 상품이 아니라 `stock`이다.
 *
 * **호출 계약**: 한 종목의 값이 모든 호출부에서 같아야 한다. 서버 경로는 `loadInstrumentProfile.ts`의 로더를, 종목
 * 페이지는 `loadPageInstrumentProfile`을 거친다. 모르는 값(`undefined`)이면 아무도 `instrument`를 넘기지 않는다.
 *
 * **한계**
 * - 이름에 브랜드도 유형어도 없는 미국 펀드(`Grayscale Bitcoin Trust`)는 공급자 값을 읽지 못하면 `stock`이라 안내가 붙지
 *   않는다.
 * - 매일 맞추면서 이름에 배수도 `Daily`도 없는 미국 상품(`ProShares Decline of the Retail Store ETF`,
 *   `Defiance Leveraged Long + Income MSTR ETF`)은 `etf`다.
 *
 * @param krxTickTable - 국내 상장 종목의 호가표(`resolveKrxTickTable`). `etp`가 ETF·ETN이다. 다른 시장에서는 읽지 않는다.
 * @param providerIsEtf - 미국 상장 종목의 FMP 프로필 `isEtf`(`resolveUsEtfFlag`). 모르면 `undefined`이고 이름 규칙만 쓴다.
 *   `isFund`는 실적을 내는 폐쇄형 펀드와 BDC에서도 참이라 받지 않는다.
 */
export function resolveInstrumentProfile(
    symbol: string,
    assetInfo: AssetInfo | null,
    krxTickTable: KrxTickTable | undefined,
    providerIsEtf?: boolean
): AnalysisInstrument | undefined {
    const named = resolveNamedInstrument(symbol, assetInfo, krxTickTable);
    if (
        isKrEquitySymbol(symbol) ||
        named?.kind === 'crypto' ||
        isFundKind(named?.kind)
    )
        return named;
    const isKnownFund =
        providerIsEtf === true ||
        classifyAssetStrict(symbol, assetInfo?.fmpSymbol) === 'etf';
    return isKnownFund
        ? fundInstrument(readableNames(symbol, assetInfo), false)
        : named;
}

/** 읽을 수 있는 이름(영문, 국내 상장이면 한글까지). 티커와 같은 이름은 이름을 읽지 못한 폴백이라 뺀다. */
function readableNames(symbol: string, assetInfo: AssetInfo | null): string[] {
    const ticker = symbol.trim().toUpperCase();
    return [
        assetInfo?.name ?? '',
        isKrEquitySymbol(symbol) ? (assetInfo?.koreanName ?? '') : '',
    ]
        .map(name => name.trim())
        .filter(name => name !== '' && name.toUpperCase() !== ticker);
}

/**
 * 이름과 국내 상장의 상장 유형만으로 읽은 상품. 미국 상장의 이름을 읽지 못했으면 `undefined`다: ETF 목록에 있는 티커라도
 * 배수와 방향은 이름을 읽어야 안다. 상품 구조를 읽었는지를 따로 말해야 하는 `get_etf_profile` 도구가 쓰고, 그 밖의 자리는
 * {@link resolveInstrumentProfile}을 쓴다.
 */
export function resolveNamedInstrument(
    symbol: string,
    assetInfo: AssetInfo | null,
    krxTickTable: KrxTickTable | undefined
): AnalysisInstrument | undefined {
    const isKr = isKrEquitySymbol(symbol);
    if (isKr && krxTickTable === undefined) return undefined;
    if (isKr && krxTickTable === 'share') return { kind: 'stock' };
    if (assetInfo === null) return isKr ? { kind: 'etf' } : undefined;
    if (marketProfileOf(assetInfo) === 'crypto') return { kind: 'crypto' };

    const names = readableNames(symbol, assetInfo);
    if (isKr) return fundInstrument(names, isKr);
    const [name] = names;
    if (name === undefined) return undefined;
    return isUsFund(symbol, name, assetInfo.fmpSymbol)
        ? fundInstrument(names, isKr)
        : { kind: 'stock' };
}
