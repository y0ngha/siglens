import type { AnalysisInstrument } from '@y0ngha/siglens-core';
import { marketProfileOf } from '@/shared/config/marketProfile/registry';
import type { AssetInfo } from '@/shared/lib/types';
import { classifyAsset, KR_ETF_BRAND_PREFIXES } from './assetClassification';

/** 이름에 있으면 펀드로 보는 유형어. 단어 단위로만 본다. */
const FUND_WORD_RE = /\b(?:ETF|ETN)s?\b/i;

/** ETN 유형어. */
const ETN_WORD_RE = /\bETNs?\b/i;

/** 회사가 아니라 상품 이름에만 쓰이는 운용 브랜드. 운용사 자신이 상장사인 Invesco·WisdomTree 등은 넣지 않는다. */
const FUND_BRAND_RE =
    /^(?:iShares|SPDR|ProShares|Direxion|MicroSectors|GraniteShares|T-REX|YieldMax|Tradr)\b/i;

/** 회사명 끝말. `ACE TECHNOLOGIES CORP`처럼 국내 ETF 브랜드와 첫 단어가 같은 회사를 걸러 낸다. */
const COMPANY_SUFFIX_RE =
    /\b(?:Corp|Corporation|Inc|Incorporated|Ltd|Limited|Co|Company|PLC)\.?$/i;

/** `3X`, `-1x`, `1.5X`, `2배`. `10X`처럼 큰 수나 `0.5X`는 읽지 않고, `배당`·`배터리`의 `배`도 배수가 아니다. */
const MULTIPLE_RE =
    /(?<![\d.])((?<=^|[\s(])[-−])?([1-5](?:\.\d{1,2})?)\s?(?:[xX](?![A-Za-z0-9])|배(?!당|터리))/g;

/** 만기·듀레이션을 말하는 `Short`. 방향이 아니다(`VIX Short-Term Futures`, `Ultra-Short Income`). */
const SHORT_MATURITY_RE =
    /\bUltra[- ]Short\b|\bShort[- ](?:Term|Duration|Maturity|Dated)\b|숏텀/gi;

/** 레버리지 론(대출)은 레버리지 상품이 아니다. */
const LEVERAGED_LOAN_RE = /\bLeveraged Loans?\b/gi;

const INVERSE_RE = /\b(?:Inverse|Bear|UltraShort)\b|인버스|곱버스/i;
const LEVERAGED_RE = /\b(?:Leveraged?|Bull)\b|레버리지/i;
const LONG_SIDE_RE = /\bLong\b|롱/i;
const SHORT_SIDE_RE = /\bShort\b|숏/i;

/** ProShares만 배수 없이 `Ultra`·`UltraPro`(정방향 배수)와 `Short`(역방향)를 상품명 규칙으로 쓴다. */
const PROSHARES_RE = /^(?:ProShares\b|프로셰어)/i;
const PROSHARES_ULTRA_RE = /\bUltra(?:Pro)?\b|울트라/i;

interface Multiple {
    readonly size: number;
    readonly negative: boolean;
}

/** 글에 적힌 배수. 서로 다른 크기가 둘 이상이면 어느 쪽이 이 상품의 것인지 알 수 없어 `null`이다. */
function statedMultiple(text: string): Multiple | null {
    const found = [...text.matchAll(MULTIPLE_RE)];
    const sizes = new Set(found.map(match => Number(match[2])));
    const [size] = sizes;
    if (size === undefined || sizes.size > 1) return null;
    return { size, negative: found.some(match => match[1] !== undefined) };
}

type Direction = 'inverse' | 'leveraged' | null;

/**
 * 이름에서 읽은 방향. 표지가 없으면 `null`이다. 매수와 매도를 함께 말하는 롱숏 펀드도 `null`이다. `Short`는 혼자서는
 * 단기채·공매도 전략과 가를 수 없어, 배수가 함께 적혔거나 ProShares 상품일 때만 하락 방향으로 읽는다.
 */
function directionOf(name: string, multiple: Multiple | null): Direction {
    const text = name
        .replace(SHORT_MATURITY_RE, ' ')
        .replace(LEVERAGED_LOAN_RE, ' ');
    const isShortSide = SHORT_SIDE_RE.test(text);
    if (isShortSide && LONG_SIDE_RE.test(text)) return null;
    const isProShares = PROSHARES_RE.test(name);
    if (
        INVERSE_RE.test(text) ||
        multiple?.negative === true ||
        (isShortSide && (multiple !== null || isProShares)) ||
        (multiple !== null && /베어/.test(text))
    )
        return 'inverse';
    if (multiple !== null) return multiple.size === 1 ? null : 'leveraged';
    return LEVERAGED_RE.test(text) ||
        (isProShares && PROSHARES_ULTRA_RE.test(text))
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

const SPONSOR_RE = new RegExp(
    `^(?:iShares|SPDR|ProShares|Direxion|MicroSectors|Invesco|Vanguard|${KR_ETF_BRAND_PREFIXES.join('|')})\\s+`,
    'i'
);
const PRODUCT_WORDS_RE =
    /\b(?:ETFs?|ETNs?|Trust|Shares|Fund|Daily|Index|Strategy|Leveraged?|Inverse|Bull|Bear|UltraShort|UltraPro|Ultra|Short|Long)\b|선물|레버리지|인버스|곱버스/gi;

/** 이름이 지수나 자산을 그대로 말할 때만 그 이름. */
function trackedIn(name: string): string | undefined {
    const rest = name
        .trim()
        .replace(SPONSOR_RE, '')
        .replace(MULTIPLE_RE, ' ')
        .replace(PRODUCT_WORDS_RE, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return TRACKED.find(([pattern]) => pattern.test(rest))?.[1];
}

function isFund(symbol: string, name: string, fmpSymbol?: string): boolean {
    // 큐레이션 목록을 먼저 본다. 이름이 회사처럼 끝나는 폐쇄형 펀드도 목록에 있으면 펀드다.
    if (classifyAsset(symbol, fmpSymbol) === 'etf') return true;
    if (COMPANY_SUFFIX_RE.test(name)) return false;
    return (
        classifyAsset(symbol, fmpSymbol, name) === 'etf' ||
        FUND_WORD_RE.test(name) ||
        FUND_BRAND_RE.test(name)
    );
}

/**
 * 종목이 어떤 상품인지 표시 이름(`koreanName ?? name`)에서 읽는다. 결과는 core의 `instrument` 입력 그대로다. 이름이
 * 없으면 `undefined`이고, 호출부는 `instrument`를 넘기지 않는다. 티커만으로 종류를 정하면 같은 종목이 이름을 읽은
 * 경로와 다른 종류가 된다. 한글명 없이 이름이 티커와 같으면 이름을 읽지 못한 폴백(`getAssetInfoResilient`)으로 보고
 * 마찬가지로 `undefined`다.
 *
 * - 확실하지 않으면 `stock`이나 배수 없는 `etf`다. 배수는 이름에 숫자로 적혀 있을 때만 싣는다. `KODEX 레버리지`나
 *   `ProShares UltraPro QQQ`는 방향은 알지만 이름에 숫자가 없어 `leverage`가 없다.
 * - 역방향 상품의 `leverage`는 음수다.
 * - ETN은 배수를 알거나 방향이 없으면 `etn`이다. 방향만 알면 `leveraged_etf`·`inverse_etf`로 낸다. core는 배수 없는
 *   `etn`에 일일 재조정 문장과 경고를 붙이지 않으므로, 발행사 신용 위험 문장보다 그 경고를 택한 것이다.
 * - `tracks`는 이름이 지수나 자산을 그대로 말할 때만 싣는다.
 * - 코인은 `marketProfile`로만 안다(심볼 모양으로는 가를 수 없다). 지수(`^`)는 상품이 아니라 `stock`이다.
 *
 * **호출 계약**: `kind`는 분석 캐시 키에 들어가므로 한 종목의 값이 모든 호출부에서 같아야 한다. 분석을 만들거나 그
 * 캐시를 읽는 서버 경로는 공용 로더 `loadInstrumentProfile`의 값을 넘기고, 종목 페이지는 그 로더와 같은 캐시 엔트리에서
 * 이미 읽은 자산 정보로 이 함수를 부른다. 이름이 없으면 아무도 `instrument`를 넘기지 않는다.
 *
 * **한계**: 이름 기반 판정이 브랜드나 상품 유형어를 모르는 펀드는 `stock`이 되어 경고가 붙지 않는다. 브랜드를 목록에
 * 더하면 같은 단어로 시작하는 상장사가 펀드로 잘못 분류된다. 제대로 고치려면 상장 데이터의 상품 유형 필드가 필요하다.
 */
export function resolveInstrumentProfile(
    symbol: string,
    assetInfo: AssetInfo | null
): AnalysisInstrument | undefined {
    if (assetInfo === null) return undefined;
    const name = (assetInfo.koreanName ?? assetInfo.name).trim();
    if (name === '') return undefined;
    if (marketProfileOf(assetInfo) === 'crypto') return { kind: 'crypto' };
    if (
        !assetInfo.koreanName &&
        name.toUpperCase() === symbol.trim().toUpperCase()
    )
        return undefined;
    if (!isFund(symbol, name, assetInfo.fmpSymbol)) return { kind: 'stock' };

    const multiple = statedMultiple(name);
    const direction = directionOf(name, multiple);
    const tracks = trackedIn(name);
    const tracked = tracks === undefined ? {} : { tracks };
    const isEtn = ETN_WORD_RE.test(name);
    if (direction === null) return { kind: isEtn ? 'etn' : 'etf', ...tracked };

    const directionalKind =
        direction === 'inverse' ? 'inverse_etf' : 'leveraged_etf';
    if (multiple === null) return { kind: directionalKind, ...tracked };
    return {
        kind: isEtn ? 'etn' : directionalKind,
        leverage: direction === 'inverse' ? -multiple.size : multiple.size,
        ...tracked,
    };
}
