/**
 * 일괄 생성 뒤의 "새 글을 보이게 하고 알리는" 단계(`scripts/explainer/generateAll.ts`가 부른다). 원격(운영) DB에 쓴 실행에서만
 * 돈다. 순서가 중요하다 — 앞 단계가 끝나야 뒤 단계가 의미가 있다:
 *
 *  1. 가이드 캐시 태그 무효화: 앱의 `PATCH /api/cron/guide-revalidate`(CRON_SECRET)를 부른다. 스크립트는 Next 밖이라 직접 못 부른다.
 *     실패하면 뒤 단계를 하지 않는다(옛 페이지를 알리면 안 된다).
 *  2. CDN 퍼지: `scripts/purge-cdn-cache.sh siglens-html`(Cloudflare 태그 퍼지). 환경(`CF_API_TOKEN`·`CF_ZONE_ID`)이 없거나 실패하면
 *     `skipped`·`failed`다(둘 다 종료 코드는 0이 아니다: 손으로 할 일이 남았다). 이때도 3단계(데우기)는 하지만 **4단계(제출)는 하지 않는다**: 엣지가 옛 HTML을 들고 있을 수 있어 크롤러가
 *     옛 페이지를 보게 된다. 대신 주소와 손으로 할 명령(퍼지 후 제출)을 찍는다.
 *  3. 데우기: 새 주소와 허브를 두 번씩 받는다. `revalidateTag(…, 'max')`는 다음 요청에 옛 본문을 주고 뒤에서 다시 만들므로
 *     첫 요청은 옛 것이고 두 번째에야 새 렌더가 나온다. 두 번째가 200이 아니거나 허브 HTML에 새 slug의 주소가 없으면 제출하지 않는다.
 *  4. IndexNow 제출(퍼지가 `done`이고 3단계가 통과했을 때만): 색인 대상(`noindex` 아닌) 새 항목과 허브 `/guide/macro`. 크론이 무효화한
 *     경로가 아니므로 대기열의 지연 계산(`indexNowNotBeforeMs`)을 쓰지 않고, 위에서 직접 무효화·퍼지·데운 뒤 바로 보낸다. 운영
 *     호스트·`NODE_ENV=production`일 때만 실제로 보낸다(`isIndexNowEnabled`). 아니면 주소만 찍는다.
 *
 * `--dry-run`은 어떤 단계도 부르지 않고 단계와 주소만 찍는다.
 */
import { guideCategoryPath, guideEntryPath } from '@/shared/lib/guidePaths';
import type { TopicBatchOutcome } from './generateAllExplainers';

const GUIDE_REVALIDATE_PATH = '/api/cron/guide-revalidate';
const GUIDE_CATEGORY = 'macro';
/** `shared/config/cdnCacheTags.ts`의 `CDN_CACHE_TAG.html`과 같다(scripts는 그 상수를 import하지 않는다). */
export const CDN_HTML_TAG = 'siglens-html';
/** 데우기 두 번 사이의 간격. 뒤에서 다시 만드는 시간을 준다. */
const WARM_GAP_MS = 5_000;

export type CdnPurgeResult = 'done' | 'skipped' | 'failed';

export interface PostBatchDeps {
    fetch(
        url: string,
        init?: { method?: string; headers?: Record<string, string> }
    ): Promise<{ status: number }>;
    /** 허브 HTML 본문을 읽는다(새 항목 링크가 들어 있는지 확인). */
    fetchText(url: string): Promise<{ status: number; body: string }>;
    purgeCdn(): Promise<CdnPurgeResult>;
    isIndexNowEnabled(): boolean;
    submitIndexNow(urls: readonly string[]): Promise<{
        submitted: number;
        ok: number;
        failed: number;
    }>;
    sleep(ms: number): Promise<void>;
    log(line: string): void;
}

export interface PostBatchOptions {
    /** 사이트 기준 주소(`https://siglens.io`). */
    readonly siteUrl: string;
    readonly cronSecret: string | undefined;
    readonly dryRun: boolean;
}

export interface PostBatchPlan {
    /** 새로 발행된 항목 주소(noindex 포함: 데우기 대상). */
    readonly publishedUrls: readonly string[];
    /** IndexNow에 낼 주소(색인 대상 항목 + 허브). 새로 발행한 글이 없으면 비어 있다. */
    readonly submitUrls: readonly string[];
    readonly hubUrl: string;
}

/** 이번 실행으로 새로 발행된 항목(`published`)만 골라 주소를 만든다. 이미 있던 글·실패한 주제는 넣지 않는다. */
export function planPostBatch(
    outcomes: readonly TopicBatchOutcome[],
    siteUrl: string
): PostBatchPlan {
    const published = outcomes.flatMap(outcome => {
        const result = outcome.results.at(-1);
        return outcome.status === 'published' && result?.status === 'published'
            ? [{ slug: outcome.topic.slug, indexable: result.indexable }]
            : [];
    });
    const hubUrl = `${siteUrl}${guideCategoryPath(GUIDE_CATEGORY)}`;
    const urlOf = (slug: string) =>
        `${siteUrl}${guideEntryPath(GUIDE_CATEGORY, slug)}`;
    return {
        publishedUrls: published.map(item => urlOf(item.slug)),
        submitUrls:
            published.length === 0
                ? []
                : [
                      ...published
                          .filter(item => item.indexable)
                          .map(item => urlOf(item.slug)),
                      hubUrl,
                  ],
        hubUrl,
    };
}

export const MANUAL_PURGE_HINT = `scripts/purge-cdn-cache.sh ${CDN_HTML_TAG}  (env: CF_API_TOKEN, CF_ZONE_ID)`;

/** 단계를 차례로 돈다. 던지지 않는다. 끝까지 갔으면 `true`, 중간에 멈췄거나 손으로 할 단계(CDN 퍼지)가 남았으면 `false`. */
export async function runPostBatch(
    outcomes: readonly TopicBatchOutcome[],
    options: PostBatchOptions,
    deps: PostBatchDeps
): Promise<boolean> {
    const plan = planPostBatch(outcomes, options.siteUrl);
    if (plan.publishedUrls.length === 0) {
        deps.log('[post] no newly published entries: nothing to do');
        return true;
    }
    deps.log(
        `[post] ${options.dryRun ? 'DRY RUN, nothing is called. ' : ''}steps: 1 revalidate guide tag, 2 purge CDN tag ${CDN_HTML_TAG}, 3 warm ${plan.publishedUrls.length + 1} URLs, 4 IndexNow ${plan.submitUrls.length} URLs`
    );
    for (const url of [...plan.publishedUrls, plan.hubUrl])
        deps.log(`[post] url ${url}`);
    for (const url of plan.submitUrls) deps.log(`[post] indexnow ${url}`);
    if (options.dryRun) return true;

    if (options.cronSecret === undefined || options.cronSecret === '') {
        deps.log(
            '[post] CRON_SECRET is not set: cannot revalidate. Stop. Run later, in order: PATCH ' +
                `${options.siteUrl}${GUIDE_REVALIDATE_PATH} (Bearer CRON_SECRET), then ${MANUAL_PURGE_HINT}, then submit the URLs above to IndexNow.`
        );
        return false;
    }
    const revalidated = await deps
        .fetch(`${options.siteUrl}${GUIDE_REVALIDATE_PATH}`, {
            method: 'PATCH',
            headers: { authorization: `Bearer ${options.cronSecret}` },
        })
        .then(response => response.status)
        .catch(() => 0);
    if (revalidated !== 200) {
        deps.log(
            `[post] 1 revalidate failed (HTTP ${revalidated === 0 ? 'network error' : revalidated}). Stop: the URLs were not purged or submitted.`
        );
        return false;
    }
    deps.log('[post] 1 revalidate ok');

    const purge = await deps.purgeCdn();
    deps.log(
        purge === 'done'
            ? '[post] 2 CDN purge ok'
            : `[post] 2 CDN purge ${purge}. Run by hand: ${MANUAL_PURGE_HINT}`
    );

    const warmUrls = [...plan.publishedUrls, plan.hubUrl];
    await Promise.all(warmUrls.map(url => deps.fetch(url).catch(() => null)));
    await deps.sleep(WARM_GAP_MS);
    const second = await Promise.all(
        warmUrls.map(async url => ({
            url,
            status: await deps
                .fetch(url)
                .then(response => response.status)
                .catch(() => 0),
        }))
    );
    const bad = second.filter(item => item.status !== 200);
    if (bad.length > 0) {
        deps.log(
            `[post] 3 warm failed for ${bad.length} URLs, IndexNow not submitted: ${bad.map(item => `${item.url} (${item.status})`).join(', ')}`
        );
        return false;
    }
    const hub = await deps
        .fetchText(plan.hubUrl)
        .catch(() => ({ status: 0, body: '' }));
    const missing = plan.publishedUrls.filter(
        url => !hub.body.includes(new URL(url).pathname)
    );
    if (hub.status !== 200 || missing.length > 0) {
        deps.log(
            `[post] 3 hub check failed (HTTP ${hub.status}): the hub HTML does not link ${missing.length} new entries, so it is still the old page. IndexNow not submitted. Missing: ${missing.join(', ')}`
        );
        return false;
    }
    deps.log(
        `[post] 3 warmed ${warmUrls.length} URLs, hub lists the new entries`
    );

    if (purge !== 'done') {
        deps.log(
            `[post] 4 IndexNow not submitted because the CDN purge was ${purge}. Do by hand, in order: ${MANUAL_PURGE_HINT}, then submit these URLs to IndexNow: ${plan.submitUrls.join(' ')}`
        );
        return false;
    }

    if (!deps.isIndexNowEnabled()) {
        deps.log(
            '[post] 4 IndexNow skipped: needs NODE_ENV=production and the production site host. Submit the URLs above by hand.'
        );
        return true;
    }
    const sent = await deps.submitIndexNow(plan.submitUrls);
    deps.log(
        `[post] 4 IndexNow submitted ${sent.submitted} URLs (ok endpoints ${sent.ok}, failed ${sent.failed})`
    );
    return sent.failed === 0;
}
