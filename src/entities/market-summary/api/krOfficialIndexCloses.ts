import 'server-only';
import { isE2EFakeMode } from '@/shared/api/e2eEnv';
import {
    fetchNaverIndexClose,
    type NaverIndexClose,
} from '@/shared/api/naver/naverIndexMarket';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { KR_INDEX_NAVER_MARKETS } from '../lib/krOfficialIndex';

/** 지수 심볼(`KS11`·`KQ11`) → 네이버의 마지막 지수 값. 못 읽은 시장은 키가 없다. */
export type KrOfficialIndexCloses = ReadonlyMap<string, NaverIndexClose>;

/**
 * 코스피·코스닥의 마지막 값을 함께 읽는다. **던지지 않는다**: 못 읽었거나 `signal`이 끊은 시장은 로그를 남기고 뺀다(호출부가
 * 공급자 행을 둔다). 시장마다 따로 끊기므로 한쪽이 늦어도 이미 읽은 다른 쪽은 남는다. 마감 글과 `/market/kr`이 같은 함수를 쓴다.
 */
export async function fetchKrOfficialIndexCloses(
    signal?: AbortSignal
): Promise<KrOfficialIndexCloses> {
    // E2E의 한국 시세는 픽스처다. 실제 네이버를 부르면 화면 값이 외부 응답에 따라 달라진다.
    if (isE2EFakeMode()) return new Map();
    const entries = await Promise.all(
        Object.entries(KR_INDEX_NAVER_MARKETS).map(async ([symbol, market]) => {
            try {
                return [
                    [
                        symbol,
                        await fetchNaverIndexClose(market, signal),
                    ] as const,
                ];
            } catch (error) {
                console.warn(
                    `[market-summary] official close of ${market} unavailable:`,
                    redactDbErrorForLog(error)
                );
                return [];
            }
        })
    );
    return new Map(entries.flat());
}
