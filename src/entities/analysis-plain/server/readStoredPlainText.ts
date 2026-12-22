import 'server-only';
import { isE2E } from '@/shared/api/e2eEnv';
import { currencyForSymbol } from '@/shared/config/marketProfile/registry';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { Locale } from '@/shared/i18n/locales';
import { parseInstant } from '../lib/priceAsOf';
import { readAnalyzedAt, resolvePriceAsOf } from './currentPrice';
import { plainInputDigest, readPlainEntries } from './plainInput';
import { findStored, tryCreateRepository } from './plainStore';

/**
 * 이미 만들어 저장한 쉬운 글만 읽는다. 없으면 `null`이고 **만들지 않는다**(LLM 호출 0, DB 읽기 한두 번).
 *
 * 저장된 분석을 다시 보여 주는 자리(종합 탭의 엿보기와 서버 seed)가 쓴다. 쉽게보기가 기본인데 다시 볼 때만 전문가용
 * 원본이 나오면, 처음 만든 사람이 본 화면과 다음 사람이 보는 화면이 달라진다. 분석을 만든 요청이 쉬운 글도 함께
 * 저장해 두므로(`rewriteToPlainLanguage`) 여기서는 찾기만 하면 된다.
 *
 * ## 기준 시점은 두 가지로 찾는다
 *
 * 저장 키에는 가격 기준 시점(`asOf`)이 들어간다. 분석이 봉 시각을 싣지 않으면(종합 분석) 그 값은 글을 쓰는 순간의
 * 장 상태로 정해진다. 쉬운 글은 대개 분석 직후에 만들어지므로 먼저 `analyzedAt`을 기준으로 구한 키로 찾는다 — 다시
 * 보는 순간의 지금만 쓰면 장이 열리거나 닫힌 뒤로는 키가 어긋난다. 첫 글이 실패해 나중에 다시 만든 글은 그때의 장
 * 상태로 저장되므로 지금 기준의 키도 함께 찾는다. 두 기준이 같으면 한 번만 읽는다.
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
        const now = new Date();
        const madeAt = parseInstant(readAnalyzedAt(analysis)) ?? now;
        const labels = await Promise.all(
            [madeAt, now].map(at =>
                resolvePriceAsOf(symbol, locale, analysis, at)
            )
        );
        const found = await Promise.all(
            [...new Set(labels)].map(asOf =>
                findStored(
                    repository,
                    locale,
                    plainInputDigest({
                        analysis,
                        entries,
                        symbol,
                        locale,
                        currency: currencyForSymbol(symbol),
                        asOf,
                    })
                )
            )
        );
        return found.find(text => text !== null && text.length > 0) ?? null;
    } catch (error) {
        console.error('[analysisPlain] stored read failed', {
            symbol,
            locale,
            error: redactDbErrorForLog(error),
        });
        return null;
    }
}
