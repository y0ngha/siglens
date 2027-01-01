import 'server-only';
import {
    runMarketNewsDigest,
    type RunMarketNewsDigestResult,
    type SubmitMarketNewsDigestOptions,
} from '@y0ngha/siglens-core';
import type { GenerationLease } from '@/shared/cache/generationSlot';
import type { Locale } from '@/shared/i18n/locales';
import type { NewsFeedCategoryId } from '../lib/categoryConfig';
import { hasDigestBody } from '../lib/hasDigestBody';
import {
    keepsMarketNewsDigestSlot,
    writeLatestMarketNewsDigest,
} from './marketNewsDigestCooldown';

interface DigestGeneration {
    readonly category: NewsFeedCategoryId;
    readonly locale: Locale;
    /**
     * `marketNewsDigestSlot`에서 받은 허락. 캐시 hit을 읽으러 왔거나 남의 진행 중인 생성에 합치는 호출은 `null`이고 자리를
     * 건드리지 않는다.
     */
    readonly lease: GenerationLease | null;
    /** 같은 키의 캐시에 본문이 빈 결과가 들어 있는가. */
    readonly isCachedEmpty: boolean;
}

/**
 * runMarketNewsDigest를 부르고, 실제로 생성됐으면(`done`) 마지막 생성본으로 남긴다. 방문자 경로와 허브 프리웜이 함께 쓴다.
 *
 * 캐시에 빈 결과가 있고 슬롯을 잡았으면(대기가 끝났다) 같은 키를 강제로 다시 만든다 — core가 빈 결과도 하루 캐시하므로
 * 그냥 부르면 그 값이 돌아온다. 자리를 실제로 적지 못했으면(`isRecorded`) 강제하지 않는다 — 대기도 적히지 않아 부를 때마다
 * 비용이 나간다.
 *
 * 자리를 쥔 호출은 성공하면 쿨다운, 실패하면 대기로 바꾸고 예외를 그대로 올린다. 예외 없이 끝나도 LLM을 부르지 않은 결과면
 * 돌려준다(`keepsMarketNewsDigestSlot`).
 */
export async function generateMarketNewsDigest(
    options: SubmitMarketNewsDigestOptions,
    { category, locale, lease, isCachedEmpty }: DigestGeneration
): Promise<RunMarketNewsDigestResult> {
    try {
        const result = await runMarketNewsDigest(
            isCachedEmpty && lease?.isRecorded === true
                ? { ...options, force: true }
                : options
        );
        assertDigestBody(result);
        if (result.status === 'done') {
            await writeLatestMarketNewsDigest(category, locale, result.result);
        }
        await (keepsMarketNewsDigestSlot(result.status)
            ? lease?.complete()
            : lease?.release());
        return result;
    } catch (error) {
        await lease?.fail();
        throw error;
    }
}

/**
 * 본문이 빈 결과(깨진 모델 응답)는 실패로 다룬다 — 마지막 생성본을 빈 글로 덮지도, 화면에 빈 요약을 그리지도 않는다.
 */
function assertDigestBody(result: RunMarketNewsDigestResult): void {
    if (
        (result.status === 'done' || result.status === 'cached') &&
        !hasDigestBody(result.result)
    ) {
        throw new Error(`digest has no body (${result.status})`);
    }
}
