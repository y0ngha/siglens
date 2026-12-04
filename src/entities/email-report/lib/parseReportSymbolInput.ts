import { validateWatchlistSymbol } from '@/entities/watchlist/lib/validateWatchlistSymbol';
import type { ReportSymbolMode } from '../model';

/** 입력이 유효하면 정규화된 심볼, 아니면 이유 없는 실패 — 호출자가 `invalid_symbol`로 옮긴다. */
export type ParseReportSymbolInputResult =
    | { ok: true; symbol: string }
    | { ok: false };

/**
 * Server Action 인자는 선언 타입과 무관하게 클라이언트가 임의 JSON을 보낼 수 있다. 모양을
 * 좁히고 심볼을 정규화(공백 제거·대문자·사이트 전역 admission 형상)한다 — 관심종목과 같은 검증기.
 */
export function parseReportSymbolInput(
    input: unknown
): ParseReportSymbolInputResult {
    if (
        typeof input !== 'object' ||
        input === null ||
        !('symbol' in input) ||
        typeof input.symbol !== 'string'
    ) {
        return { ok: false };
    }
    const validated = validateWatchlistSymbol(input.symbol);
    return validated.ok
        ? { ok: true, symbol: validated.symbol }
        : { ok: false };
}

/** 종목과 보기가 모두 유효하면 정규화된 값, 아니면 이유 없는 실패. */
export type ParseReportSymbolModeInputResult =
    | { ok: true; symbol: string; mode: ReportSymbolMode }
    | { ok: false };

/** 종목별 보기 바꾸기 입력. 심볼은 {@link parseReportSymbolInput}과 같은 검증을 거치고 보기는 두 값 중 하나여야 한다. */
export function parseReportSymbolModeInput(
    input: unknown
): ParseReportSymbolModeInputResult {
    const parsed = parseReportSymbolInput(input);
    if (
        !parsed.ok ||
        typeof input !== 'object' ||
        input === null ||
        !('mode' in input) ||
        (input.mode !== 'detail' && input.mode !== 'summary')
    ) {
        return { ok: false };
    }
    return { ok: true, symbol: parsed.symbol, mode: input.mode };
}
