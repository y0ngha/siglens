import 'server-only';
import { isE2E } from '@/shared/api/e2eEnv';
import { currencyForSymbol } from '@/shared/config/marketProfile/registry';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { Locale } from '@/shared/i18n/locales';
import { isAsOfFixedByAnalysis } from '../lib/analysisAsOf';
import { resolvePriceAsOf } from './currentPrice';
import { plainInputDigest, readPlainEntries } from './plainInput';
import { findStored, tryCreateRepository } from './plainStore';

/**
 * 이미 만들어 저장한 쉬운 글만 읽는다. 없으면 `null`이고 **만들지 않는다**(LLM 호출 0, DB 읽기 한 번).
 *
 * 저장된 분석을 다시 보여 주는 자리(종합 탭의 엿보기와 서버 seed)와 봇의 분석 스트림 요청이 쓴다. 쉽게보기가 기본인데 다시 볼 때만 전문가용
 * 원본이 나오면, 처음 만든 사람이 본 화면과 다음 사람이 보는 화면이 달라진다. 분석을 만든 요청이 쉬운 글도 함께
 * 저장해 두므로(`rewriteToPlainLanguage`) 여기서는 찾기만 하면 된다.
 *
 * 보는 시각은 키에 영향을 주지 않는다. 가격 기준 시점(`asOf`)은 분석 결과가 정한 것일 때만 키에 들어가므로
 * (`plainInputDigest`), 장이 열리거나 닫힌 뒤에 다시 봐도 만들 때와 같은 키를 얻는다.
 *
 * 이 함수는 던지지 않는다. 저장소 장애·시간 초과는 모두 `null`이고, 호출부는 원본만 보여 준다.
 */
export async function readStoredPlainText(
    analysis: unknown,
    symbol: string,
    locale: Locale
): Promise<string | null> {
    if (isE2E()) return null;
    try {
        const entries = readPlainEntries(analysis);
        if (entries.length === 0) return null;
        const repository = tryCreateRepository();
        if (repository === null) return null;
        const stored = await findStored(
            repository,
            locale,
            plainInputDigest({
                analysis,
                entries,
                symbol,
                locale,
                currency: currencyForSymbol(symbol),
                // 분석이 정한 문구가 아니면 키에 들어가지 않는다 — 시장 프로필 조회(I/O)를 하지 않는다.
                asOf: isAsOfFixedByAnalysis(analysis)
                    ? await resolvePriceAsOf(symbol, locale, analysis)
                    : undefined,
            })
        );
        return stored !== null && stored.length > 0 ? stored : null;
    } catch (error) {
        console.error('[analysisPlain] stored read failed', {
            symbol,
            locale,
            error: redactDbErrorForLog(error),
        });
        return null;
    }
}
