import 'server-only';
import { roundNumbersDeep } from '@/entities/bars/lib/roundIndicators';
import {
    AGENT_MACRO_QUOTES_MAX,
    type AgentMacroInstrument,
} from '@/features/agent-tools/lib/macroInstruments';
import {
    macroChanges,
    macroRange52w,
    type MacroSeries,
} from '@/features/agent-tools/lib/macroQuoteMath';
import type { ToolExecutor } from '@/features/agent-tools/model';
import { getMacroIntraday } from '@/features/agent-tools/server/tools/getMacroIntraday';
import {
    getYahooMacroDailyCloses,
    getYahooMacroQuotes,
    type YahooMacroDaily,
    type YahooMacroQuote,
} from '@/shared/api/yahoo/yahooMacroSource';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';
import { zonedDate } from '@/shared/lib/marketSessionDate';

interface InstrumentSpec {
    yahooSymbol: string;
    unit: string;
}

/** 모델이 고르는 키 → Yahoo 심볼·단위. 자유 심볼은 받지 않는다(열거는 core가 검증하고, 타입이 전 키 매핑을 강제한다). */
const INSTRUMENTS: Record<AgentMacroInstrument, InstrumentSpec> = {
    wti: { yahooSymbol: 'CL=F', unit: 'USD per barrel' },
    brent: { yahooSymbol: 'BZ=F', unit: 'USD per barrel' },
    gold: { yahooSymbol: 'GC=F', unit: 'USD per troy ounce' },
    silver: { yahooSymbol: 'SI=F', unit: 'USD per troy ounce' },
    copper: { yahooSymbol: 'HG=F', unit: 'USD per pound' },
    natural_gas: { yahooSymbol: 'NG=F', unit: 'USD per MMBtu' },
    sp500_futures: { yahooSymbol: 'ES=F', unit: 'index points' },
    nasdaq100_futures: { yahooSymbol: 'NQ=F', unit: 'index points' },
    dow_futures: { yahooSymbol: 'YM=F', unit: 'index points' },
    russell2000_futures: { yahooSymbol: 'RTY=F', unit: 'index points' },
    dollar_index: { yahooSymbol: 'DX-Y.NYB', unit: 'index' },
    usd_krw: { yahooSymbol: 'KRW=X', unit: 'KRW per USD' },
    jpy_krw: { yahooSymbol: 'JPYKRW=X', unit: 'KRW per JPY' },
    eur_krw: { yahooSymbol: 'EURKRW=X', unit: 'KRW per EUR' },
    cny_krw: { yahooSymbol: 'CNYKRW=X', unit: 'KRW per CNY' },
    usd_jpy: { yahooSymbol: 'JPY=X', unit: 'JPY per USD' },
    eur_usd: { yahooSymbol: 'EURUSD=X', unit: 'USD per EUR' },
};

function isInstrument(value: unknown): value is AgentMacroInstrument {
    return typeof value === 'string' && Object.hasOwn(INSTRUMENTS, value);
}

/** 입력 정리: 열거 밖 값은 버리고 중복은 첫 등장만 남긴다. 개수 상한 검사는 호출부가 한다. */
function pickInstruments(raw: unknown): AgentMacroInstrument[] {
    const list = Array.isArray(raw) ? raw : [];
    return [...new Set(list.filter(isInstrument))];
}

function contractOf(quote: YahooMacroQuote) {
    if (quote.quoteType !== 'FUTURE') return null;
    return {
        name: quote.name,
        expiry: quote.contractExpiryIso?.slice(0, 10) ?? null,
    };
}

/**
 * 일봉과 함께, 시세 시각을 **그 일봉의 시간대**로 읽은 날짜를 붙인다 — 다른 시간대로 읽으면 자정 근처 시세가 일봉과 하루
 * 어긋난다.
 */
function seriesOf(
    daily: YahooMacroDaily | null,
    asOf: string
): MacroSeries | null {
    return (
        daily && {
            quoteDate: zonedDate(new Date(asOf), daily.timeZone),
            rows: daily.rows,
        }
    );
}

async function loadInstrument(
    instrument: AgentMacroInstrument,
    quote: YahooMacroQuote | null,
    nowIso: string
) {
    if (quote === null) return { instrument, found: false as const };
    const { yahooSymbol, unit } = INSTRUMENTS[instrument];
    const isFuture = quote.quoteType === 'FUTURE';
    if (isFuture && quote.contractSymbol === null)
        console.warn('[get_macro_quotes] no contract symbol', yahooSymbol);
    // 선물의 1주·1개월은 해당 월물 일봉으로만 잰다. 연속 월물은 실시간 가격과 다른 월물일 수 있어 대신 쓰지 않는다.
    const [daily, contractDaily] = await Promise.all([
        getYahooMacroDailyCloses(yahooSymbol),
        isFuture && quote.contractSymbol !== null
            ? getYahooMacroDailyCloses(quote.contractSymbol)
            : null,
    ]);
    const asOf = quote.timeIso ?? nowIso;
    const far = seriesOf(daily, asOf);
    const near = isFuture ? seriesOf(contractDaily, asOf) : far;
    return {
        instrument,
        found: true as const,
        name: quote.name,
        price: quote.price,
        changePct: quote.changePct,
        unit,
        currency: quote.currency,
        contract: contractOf(quote),
        quoteDelayMinutes: quote.delayMinutes,
        asOf,
        changes:
            near === null && far === null
                ? null
                : macroChanges(quote.price, { near, far }),
        range52w: far && macroRange52w(quote.price, far.quoteDate, far.rows),
    };
}

/**
 * 원자재·지수 선물·달러 인덱스·원달러 시세. 항목마다 독립이라(`allSettled`) 한 항목의 실패가 나머지를
 * 비우지 않는다. 일봉을 못 받으면 시세만 돌려주고 `changes`·`range52w`는 `null`이다.
 * 선물의 1주·1개월은 해당 월물 일봉 기준이다. 3개월·1년·52주 범위는 연속 선물(`=F`) 일봉이라 월물 교체를 이어 붙인
 * 롤 효과가 섞인다(도구 설명이 안내한다).
 */
export const getMacroQuotesTool: ToolExecutor = async args => {
    // 하루 모드: `intradayDate`가 있으면 시세 대신 그날 15분 슬롯의 같이 움직임을 돌려준다(`instruments`는 보지 않는다).
    if (args.intradayDate !== undefined)
        return getMacroIntraday({
            date: args.intradayDate,
            timeZone: args.timeZone,
        });
    const instruments = pickInstruments(args.instruments);
    if (instruments.length === 0) return { error: 'no_instruments' };
    // 조용히 자르면 모델이 요청한 항목이 빠진 줄 모르고 답한다 — 거절하고 아무것도 받지 않는다.
    if (instruments.length > AGENT_MACRO_QUOTES_MAX)
        return { error: 'too_many_instruments', max: AGENT_MACRO_QUOTES_MAX };
    const nowIso = new Date().toISOString();
    // 시세는 캐시 miss만 묶어 한 번에 받는다(실패하면 전부 null이라 항목마다 found:false).
    const quotes = await getYahooMacroQuotes(
        instruments.map(instrument => INSTRUMENTS[instrument].yahooSymbol)
    ).catch((error: unknown) => {
        logToolDegrade('get_macro_quotes', 'quotes', error);
        return new Map<string, YahooMacroQuote | null>();
    });
    // 종목마다 자기 실패를 자기 자리에서 `found: false`로 바꾼다 — 한 종목의 실패가 나머지를 비우지 않는다.
    const items = await Promise.all(
        instruments.map(instrument =>
            loadInstrument(
                instrument,
                quotes.get(INSTRUMENTS[instrument].yahooSymbol) ?? null,
                nowIso
            ).catch((error: unknown) => {
                logToolDegrade('get_macro_quotes', instrument, error);
                return { instrument, found: false as const };
            })
        )
    );
    return roundNumbersDeep({
        asOf: nowIso,
        source: 'Yahoo Finance (futures and FX quotes, delayed)',
        quotes: items,
    });
};
