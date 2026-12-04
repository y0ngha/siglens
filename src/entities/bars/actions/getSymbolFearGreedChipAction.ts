'use server';

import type { FearGreedSnapshot } from '@y0ngha/siglens-core';
import { getAssetInfoStatic } from '@/entities/ticker/server/getAssetInfoStatic';
import { marketProfileOf } from '@/shared/config/marketProfile/registry';
import { isAdmissibleSymbolShape } from '@/shared/config/ticker';
import { logActionError } from '@/shared/lib/logActionError';
import { getSymbolFearGreedChipStatic } from '../server/sessionBarsStaticCache';

/** 페이지가 허용하는 심볼의 최대 길이 — 형식 검사 전에 길이부터 본다(SERVER.md#SA-7). */
const SYMBOL_MAX_LENGTH = 16;

/**
 * 헤더 공포·탐욕 칩의 **지금 세션** 값. 칩이 서버 HTML에 박힌 값보다 새 세션이 열렸을 때만
 * 클라이언트가 부른다(`useFreshFearGreedChip`).
 *
 * 칩 값은 각 탭의 ISR HTML에 들어가는데, 거의 찾지 않는 탭(종합 등)은 오래된 HTML이 stale로 한 번
 * 나가고 CDN이 그 응답을 s-maxage 동안 들고 있어 며칠 전 세션 값이 보였다. 이 액션은 레이아웃과
 * **같은 세션 키 캐시**(`getSymbolFearGreedChipStatic`)를 읽으므로 탭마다 값이 갈리지 않고, 세션당
 * 한 번만 계산된다.
 *
 * 비용 상한(SERVER.md#SA-17): 칩 캐시는 세션 날짜가 키라 종목·세션마다 FMP 봉 조회가 한 번뿐이고, 그 뒤
 * 호출은 캐시 읽기다. 클라이언트도 종목·세션당 한 번만 부른다(React Query 키에 세션 날짜, `staleTime:
 * Infinity`). 그래서 이 액션을 여러 번 불러도 FMP 비용은 세션당 종목 수를 넘지 않는다.
 *
 * 받는 인자는 심볼뿐이다. 시장 프로필과 FMP 심볼은 서버가 푼 자산에서 정한다 — 클라이언트 값을
 * 믿으면 아무 심볼의 봉을 끌어오는 통로가 된다. 형식이 어긋나거나 실재하지 않거나 조회가 실패하면
 * `null`이고, 호출부는 서버 HTML의 값을 그대로 둔다.
 */
export async function getSymbolFearGreedChipAction(
    symbol: unknown
): Promise<FearGreedSnapshot | null> {
    if (typeof symbol !== 'string' || symbol.length > SYMBOL_MAX_LENGTH)
        return null;
    const upper = symbol.toUpperCase();
    if (!isAdmissibleSymbolShape(upper)) return null;
    try {
        const assetInfo = await getAssetInfoStatic(upper);
        if (assetInfo === null) return null;
        return await getSymbolFearGreedChipStatic(
            upper,
            marketProfileOf(assetInfo),
            assetInfo.fmpSymbol
        );
    } catch (error) {
        // 프로바이더 오류 객체는 심볼·URL을 담을 수 있어 이름·코드만 남긴다(SERVER.md#SA-19).
        logActionError(
            '[getSymbolFearGreedChipAction] degraded to null',
            error
        );
        return null;
    }
}
