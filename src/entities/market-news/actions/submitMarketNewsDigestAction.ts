'use server';

import {
    peekMarketNewsDigestCache,
    type RunMarketNewsDigestResult,
    type SubmitMarketNewsDigestOptions,
} from '@y0ngha/siglens-core';
import { getTranslations } from 'next-intl/server';
import { takeVisitorTurn } from '@/shared/cache/generationSlot';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { Locale } from '@/shared/i18n/locales';
import { generateMarketNewsDigest } from '../api/generateMarketNewsDigest';
import {
    marketNewsDigestSlot,
    readLatestMarketNewsDigest,
} from '../api/marketNewsDigestCooldown';
import { getMarketNewsList } from '../api/marketNewsRepository';
import {
    CATEGORY_CONFIG,
    type NewsFeedCategoryId,
} from '../lib/categoryConfig';
import { selectDigestNews, toCoreFeedCategory } from '../lib/digestInput';
import { hasDigestBody } from '../lib/hasDigestBody';
import {
    DEFAULT_DIGEST_MODEL_ID,
    DIGEST_REASONING,
} from '../lib/marketNewsConstants';
import type { SubmitMarketNewsDigestActionResult } from './submitMarketNewsDigestActionTypes';

/** 저장된 마지막 생성본을 `cached` 결과로. 없으면 `null`. */
async function readSavedDigest(
    category: NewsFeedCategoryId,
    locale: Locale
): Promise<RunMarketNewsDigestResult | null> {
    const latest = await readLatestMarketNewsDigest(category, locale);
    return latest === null ? null : { status: 'cached', result: latest.digest };
}

/** 사용자에게 그대로 보이는 실패 문구. 영어 리터럴이 전 로케일에 나가고 있었다. */
async function digestErrorMessage(locale: Locale): Promise<string> {
    const t = await getTranslations({ locale, namespace: 'app.api.stream' });
    return t('digestFailed');
}

/**
 * Server Action: 시장 뉴스 카테고리 다이제스트를 생성(또는 캐시에서 조회)한다.
 *
 * 티어/BYOK 게이트가 없다 — 카테고리 다이제스트는 공개이고 고정된 공용 모델을 쓴다.
 * DB의 보강된 행을 `selectDigestNews`로 상위 기사로 추려 core `runMarketNewsDigest`에
 * 넘긴다.
 *
 * 이 액션은 User-Agent를 읽지 않는다. 봇인지는 분석 스트림 라우트가 정해 `cacheOnly`로 넘긴다
 * (`src/app/api/analysis/stream/route.ts` 상단의 불변식). `cacheOnly`면 지금 캐시, 없으면 마지막 생성본을 주고 다시
 * 만들지 않는다. 저장된 것이 아무것도 없을 때만 아래 일반 경로(생성 슬롯 포함)로 만든다 — 방문이 드문 로케일의 페이지가
 * 크롤러에게 계속 빈 채로 남지 않게.
 *
 * 비용(2026-10): core 키는 기사 목록에서 파생돼 새 기사가 분석될 때마다
 * 갈린다. 그래서 키 miss일 때는 카테고리 × 로케일별 1시간 생성 슬롯
 * (`marketNewsDigestCooldown`)을 잡은 호출만 생성하고, 못 잡은 호출은 마지막 생성본을
 * `cached`로 돌려준다. 마지막 생성본도 없으면 끝난 생성의 쿨다운만 남은 슬롯을 넘겨받아 만든다 —
 * 빈 화면보다 낫고, 그 생성이 마지막 생성본을 채운다. 누가 만드는 중이면 core가 합쳐 주는 그 결과를
 * 받고, 실패 뒤의 대기 중이면 만들지 않고 오류를 준다(`takeVisitorTurn`).
 *
 * 지금 캐시의 본문이 비었으면(깨진 모델 응답) 미스와 같다: 슬롯을 잡은 호출만 같은 키를 강제로 다시 만들고, 대기 중이면
 * 마지막 생성본을 준다. 슬롯의 대기 규칙은 허브 프리웜과 같은 함수(`generateMarketNewsDigest`)가 맡는다.
 */
export async function submitMarketNewsDigestAction(
    category: NewsFeedCategoryId,
    /**
     * 요청 로케일. 게이트 거부 문구가 사용자에게 그대로 보이는데
     * `/api/*`는 next-intl matcher 밖이라 액션이 스스로 알 수 없다.
     * **기본값을 두지 않는다** — 두면 호출부에서 빠져도 타입체커가 못 잡는다
     * (실측: `resolveRequestLocale`을 상수로 바꿔도 10,516개 테스트가 초록이었다).
     */
    locale: Locale,
    signal?: AbortSignal,
    cacheOnly: boolean = false
): Promise<SubmitMarketNewsDigestActionResult> {
    try {
        // 알 수 없는 카테고리는 CATEGORY_CONFIG 접근 전에 차단한다.
        // 타입으로는 막히지만 런타임 직렬화(SSE JSON 파라미터 등)에서 타입이 우회될 수
        // 있으므로 명시적 가드를 둔다.
        if (!Object.hasOwn(CATEGORY_CONFIG, category)) {
            return { status: 'error', error: await digestErrorMessage(locale) };
        }
        const { sentinel, koLabel } = CATEGORY_CONFIG[category];
        const rows = await getMarketNewsList(sentinel);

        // 프롬프트 크기를 묶으려고 시장을 움직일 상위 기사만 남긴다.
        const news = selectDigestNews(rows);

        const options: SubmitMarketNewsDigestOptions = {
            category: toCoreFeedCategory(category),
            // 화면 로케일을 AI 산출물 언어로 그대로 넘긴다 — core 0.53.0부터
            // 받는다. `ko`는 접미 없는 기존 캐시 키를 그대로 맞힌다.
            locale,
            categoryLabel: koLabel,
            modelId: DEFAULT_DIGEST_MODEL_ID,
            news,
            // 캐시 키 성분 — 허브 프리웜·SSR peek와 같은 상수를 쓴다(`DIGEST_REASONING` 주석).
            reasoning: DIGEST_REASONING,
            skipEnqueueIfMiss: false,
            signal,
        };

        // 기사 0건(`no_news`)과 캐시 hit은 LLM을 부르지 않으므로 슬롯을 건드리지 않는다.
        const cached =
            news.length > 0 ? await peekMarketNewsDigestCache(options) : null;
        const isCachedEmpty = cached !== null && !hasDigestBody(cached);
        const needsGeneration =
            news.length > 0 && (cached === null || isCachedEmpty);
        if (cacheOnly && cached !== null && !isCachedEmpty) {
            // 캐시 전용이면 core를 다시 부르지 않는다 — 그사이 캐시가 만료되면 생성으로 바뀐다.
            return { status: 'cached', result: cached };
        }
        if (cacheOnly && needsGeneration) {
            // 마지막 생성본도 없으면 아래로 간다.
            const saved = await readSavedDigest(category, locale);
            if (saved !== null) return saved;
        }
        const turn = needsGeneration
            ? await takeVisitorTurn(
                  marketNewsDigestSlot,
                  { category, locale },
                  () => readSavedDigest(category, locale)
              )
            : null;
        if (turn?.kind === 'stored') {
            return (
                turn.saved ?? {
                    status: 'error',
                    error: await digestErrorMessage(locale),
                }
            );
        }
        try {
            return await generateMarketNewsDigest(options, {
                category,
                locale,
                lease: turn?.kind === 'generate' ? turn.lease : null,
                isCachedEmpty,
            });
        } catch (error) {
            // 만들지 못했으면 이미 있는 글이 오류보다 낫다. 없으면 바깥 catch가 기록한다.
            const saved = await readSavedDigest(category, locale);
            if (saved === null) throw error;
            console.error(
                '[submitMarketNewsDigestAction] failed, serving saved digest:',
                redactDbErrorForLog(error)
            );
            return saved;
        }
    } catch (error) {
        console.error(
            '[submitMarketNewsDigestAction]',
            redactDbErrorForLog(error)
        );
        return { status: 'error', error: await digestErrorMessage(locale) };
    }
}
