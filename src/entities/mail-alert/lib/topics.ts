import type { SignalType } from '@y0ngha/siglens-core';
import { validateWatchlistSymbol } from '@/entities/watchlist/lib/validateWatchlistSymbol';
import type {
    MailAlertFearGreedMarket,
    MailAlertItem,
    MailAlertMarketWrapMarket,
    MailAlertTopic,
} from '../model';
import {
    MAIL_ALERT_FEAR_GREED_MARKETS,
    MAIL_ALERT_MARKET_WRAP_MARKETS,
    MAIL_ALERT_SIGNAL_TYPES,
} from './mailAlertConstants';
import { categoriesFromStored, zonesFromStored } from './symbolAlertOptions';

/** `mail_alert_topics`의 (kind, key) 한 행. */
export interface MailAlertTopicRow {
    readonly kind: MailAlertTopic['kind'];
    readonly key: string;
}

export function topicToRow(topic: MailAlertTopic): MailAlertTopicRow {
    switch (topic.kind) {
        case 'symbol':
            return { kind: 'symbol', key: topic.symbol };
        case 'signal':
            return { kind: 'signal', key: topic.signalType };
        case 'fear_greed':
            return { kind: 'fear_greed', key: topic.market };
        case 'symbol_fear_greed':
            return { kind: 'symbol_fear_greed', key: topic.symbol };
        case 'market_wrap':
            return { kind: 'market_wrap', key: topic.market };
    }
}

/** 항목 하나를 가리키는 문자열 키(`kind:key`). 목록의 React key와 "이 항목인가" 비교에 쓴다. */
export function topicKey(topic: MailAlertTopic): string {
    const { kind, key } = topicToRow(topic);
    return `${kind}:${key}`;
}

function isSignalType(value: string): value is SignalType {
    return MAIL_ALERT_SIGNAL_TYPES.some(type => type === value);
}

function isFearGreedMarket(value: string): value is MailAlertFearGreedMarket {
    return MAIL_ALERT_FEAR_GREED_MARKETS.some(market => market === value);
}

function isMarketWrapMarket(value: string): value is MailAlertMarketWrapMarket {
    return MAIL_ALERT_MARKET_WRAP_MARKETS.some(market => market === value);
}

/** 저장된 행 → 항목. 모르는 종류·값(허용 목록에서 빠진 옛 행 등)은 `null`이라 호출자가 건너뛴다. */
export function rowToTopic(row: {
    readonly kind: string;
    readonly key: string;
    /** 저장된 세부 선택. 없거나 `null`이면 기존 동작(모든 범주, 극단 구간)이다. */
    readonly options?: {
        readonly categories?: unknown;
        readonly zones?: unknown;
    } | null;
}): MailAlertTopic | null {
    switch (row.kind) {
        case 'symbol': {
            const result = validateWatchlistSymbol(row.key);
            if (!result.ok || result.symbol !== row.key) return null;
            const categories = categoriesFromStored(row.options);
            return categories === undefined
                ? { kind: 'symbol', symbol: row.key }
                : { kind: 'symbol', symbol: row.key, categories };
        }
        case 'symbol_fear_greed': {
            const result = validateWatchlistSymbol(row.key);
            if (!result.ok || result.symbol !== row.key) return null;
            const zones = zonesFromStored(row.options);
            return zones === undefined
                ? { kind: 'symbol_fear_greed', symbol: row.key }
                : { kind: 'symbol_fear_greed', symbol: row.key, zones };
        }
        case 'signal':
            return isSignalType(row.key)
                ? { kind: 'signal', signalType: row.key }
                : null;
        case 'fear_greed': {
            if (!isFearGreedMarket(row.key)) return null;
            const zones = zonesFromStored(row.options);
            return zones === undefined
                ? { kind: 'fear_greed', market: row.key }
                : { kind: 'fear_greed', market: row.key, zones };
        }
        case 'market_wrap':
            return isMarketWrapMarket(row.key)
                ? { kind: 'market_wrap', market: row.key }
                : null;
        default:
            return null;
    }
}

function readField(
    input: FormData | Readonly<Record<string, unknown>>,
    name: string
): string | null {
    const value = input instanceof FormData ? input.get(name) : input[name];
    return typeof value === 'string' ? value : null;
}

/**
 * 화면·액션 입력 → 항목. `kind`에 맞는 필드(`symbol` | `signalType` | `market`)만 읽는다(종목 공포 탐욕도 `symbol`).
 * 심볼은 관심종목과 같은 검증·대문자화를 거치고, 신호 유형·시장은 허용 목록에 있어야 한다.
 * 어느 하나라도 어긋나면 `null`.
 */
export function parseTopicInput(
    input: FormData | Readonly<Record<string, unknown>>
): MailAlertTopic | null {
    const kind = readField(input, 'kind');
    if (kind === 'symbol' || kind === 'symbol_fear_greed') {
        const raw = readField(input, 'symbol');
        if (raw === null) return null;
        const result = validateWatchlistSymbol(raw);
        return result.ok ? { kind, symbol: result.symbol } : null;
    }
    if (kind === 'signal') {
        const value = readField(input, 'signalType');
        return value !== null && isSignalType(value)
            ? { kind: 'signal', signalType: value }
            : null;
    }
    if (kind === 'fear_greed') {
        const value = readField(input, 'market');
        return value !== null && isFearGreedMarket(value)
            ? { kind: 'fear_greed', market: value }
            : null;
    }
    if (kind === 'market_wrap') {
        const value = readField(input, 'market');
        return value !== null && isMarketWrapMarket(value)
            ? { kind: 'market_wrap', market: value }
            : null;
    }
    return null;
}

/** 공포 탐욕 시장 여럿을 한 번에 담는 입력 필드. 폼은 쉼표로 이은 문자열, 호출은 문자열 배열도 받는다. */
export const FEAR_GREED_MARKETS_FIELD = 'markets';

function readMarketList(
    input: FormData | Readonly<Record<string, unknown>>
): readonly unknown[] | null {
    const value =
        input instanceof FormData
            ? input.get(FEAR_GREED_MARKETS_FIELD)
            : input[FEAR_GREED_MARKETS_FIELD];
    if (typeof value === 'string') return value.split(',');
    return Array.isArray(value) ? value : null;
}

/**
 * 화면·액션 입력 → 항목 목록. 공포 탐욕 항목은 `market` 하나 대신 `markets`(쉼표 문자열 또는 배열)로 시장 여럿을
 * 한 번에 가리킬 수 있다(홈의 미국·한국 한 번에 받기). 나머지 종류는 {@link parseTopicInput}과 같고 항목 하나다.
 * 어느 하나라도 어긋나거나(문자열이 아닌 값 포함) 중복·빈 목록이면 `[]`이라 호출자가 잘못된 입력으로 거절한다.
 */
export function parseTopicsInput(
    input: FormData | Readonly<Record<string, unknown>>
): readonly MailAlertTopic[] {
    const markets =
        readField(input, 'kind') === 'fear_greed'
            ? readMarketList(input)
            : null;
    if (markets === null) {
        const single = parseTopicInput(input);
        return single === null ? [] : [single];
    }
    const topics = markets.map(market =>
        parseTopicInput({ kind: 'fear_greed', market })
    );
    const parsed = topics.filter(topic => topic !== null);
    const unique = new Set(parsed.map(topicKey));
    return parsed.length === markets.length && unique.size === parsed.length
        ? parsed
        : [];
}

/** 아침 시장 요약의 반복 방지 키. 세션 날짜가 들어 있어 같은 세션만 막고 다음 세션은 새 키다. */
export function marketWrapKey(
    market: MailAlertMarketWrapMarket,
    sessionDate: string
): string {
    return `market_wrap:${market}:${sessionDate}`;
}

/**
 * 최근에 이미 보낸 항목인지 가르는 키. 날짜는 넣지 않는다 — 같은 항목이 며칠 뒤 다시 열려도 같은 키라서 7일 창
 * 안에서는 걸러진다.
 *
 * - 신호: (시장, 종목, 유형). 공포·탐욕: (시장, 구간). 종목 공포·탐욕: (종목, 구간).
 * - 아침 시장 요약: (시장, 세션 날짜) — 같은 세션의 글은 한 번만 보낸다.
 * - 추세: (시장, 종목) — 종목당 7일에 한 줄이다. 같은 종목의 추세 판정은 사흘 안에 옛 값으로 돌아오는 일이 잦아
 *   (2017~2026 65종목 재생 측정에서 41.8%) 바뀐 방향마다 따로 알리면 같은 종목이 거의 매주 올라온다.
 * - 가격대: (시장, 종목, 분석 시각, 선의 종류, 가격). 진입 구간과 무효화 기준: (시장, 종목, 분석 시각, 구간 위치) — 같은
 *   분석의 같은 선·구간은 다시 알리지 않고, 새 분석이 나오면 새 키다.
 */
export function suppressionKey(item: MailAlertItem): string {
    switch (item.kind) {
        case 'signal':
            return `s:${item.market}:${item.symbol}:${item.signalType}`;
        case 'fear_greed':
            return `f:${item.market}:${item.zone}`;
        case 'symbol_fear_greed':
            return `sf:${item.symbol}:${item.zone}`;
        case 'market_wrap':
            return marketWrapKey(item.market, item.sessionDate);
        case 'change': {
            const { change } = item;
            const prefix = `${item.market}:${item.symbol}`;
            switch (change.kind) {
                case 'trend':
                    return `t:${prefix}`;
                case 'level':
                    return `l:${prefix}:${change.analyzedAt}:${change.side}:${change.price}`;
                case 'plan_zone':
                    return `pp:${prefix}:${change.analyzedAt}:${change.position}`;
                case 'plan_stopped':
                    return `pp:${prefix}:${change.analyzedAt}:stopped`;
            }
        }
    }
}
