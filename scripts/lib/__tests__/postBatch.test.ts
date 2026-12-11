import { describe, expect, it, vi } from 'vitest';
import type { TopicExplainerResult } from '@/app/api/cron/explainer/writeTopicExplainer';
import type { ExplainerTopic } from '@/entities/macro-explainer/model';
import type { TopicBatchOutcome } from '../generateAllExplainers';
import { planPostBatch, runPostBatch, type PostBatchDeps } from '../postBatch';

const SITE = 'https://siglens.io';

function topic(key: string): ExplainerTopic {
    return {
        key,
        slug: key,
        titleKo: key,
        market: 'us',
        aliases: [],
        calendarPattern: /(?!)/,
        related: [],
        sources: [],
    };
}

function published(key: string, indexable = true): TopicBatchOutcome {
    const result = {
        status: 'published',
        topic: key,
        indexable,
        draft: {},
    } as unknown as TopicExplainerResult;
    return {
        topic: topic(key),
        status: 'published',
        attempts: 1,
        results: [result],
    };
}

const stored = (key: string): TopicBatchOutcome => ({
    topic: topic(key),
    status: 'already_stored',
    attempts: 0,
    results: [],
});

function deps(overrides: Partial<PostBatchDeps> = {}) {
    const calls: string[] = [];
    const base: PostBatchDeps = {
        fetch: vi.fn(async (url: string, init?: { method?: string }) => {
            calls.push(`${init?.method ?? 'GET'} ${url}`);
            return { status: 200 };
        }),
        fetchText: vi.fn(async () => ({
            status: 200,
            body: '<a href="/guide/macro/cpi">CPI</a><a href="/guide/macro/vix">VIX</a>',
        })),
        purgeCdn: vi.fn(async () => {
            calls.push('purge');
            return 'done' as const;
        }),
        isIndexNowEnabled: () => true,
        submitIndexNow: vi.fn(async urls => {
            calls.push(`indexnow ${urls.length}`);
            return { submitted: urls.length, ok: 2, failed: 0 };
        }),
        sleep: vi.fn(async () => undefined),
        log: vi.fn(),
    };
    return { calls, deps: { ...base, ...overrides } };
}

const OPTIONS = { siteUrl: SITE, cronSecret: 'secret', dryRun: false };

describe('planPostBatch', () => {
    it('이번에 새로 발행된 항목만 담고 허브를 더한다(noindex는 제출에서 뺀다)', () => {
        const plan = planPostBatch(
            [published('cpi'), published('vix', false), stored('fomc')],
            SITE
        );

        expect(plan.publishedUrls).toEqual([
            `${SITE}/guide/macro/cpi`,
            `${SITE}/guide/macro/vix`,
        ]);
        expect(plan.submitUrls).toEqual([
            `${SITE}/guide/macro/cpi`,
            `${SITE}/guide/macro`,
        ]);
    });

    it('새로 발행한 글이 없으면 제출할 주소도 없다', () => {
        expect(planPostBatch([stored('cpi')], SITE).submitUrls).toEqual([]);
    });
});

describe('runPostBatch', () => {
    it('무효화 → 퍼지 → 데우기(두 번) → IndexNow 순서로 돈다', async () => {
        const { calls, deps: d } = deps();

        const ok = await runPostBatch([published('cpi')], OPTIONS, d);

        expect(ok).toBe(true);
        expect(calls).toEqual([
            `PATCH ${SITE}/api/cron/guide-revalidate`,
            'purge',
            `GET ${SITE}/guide/macro/cpi`,
            `GET ${SITE}/guide/macro`,
            `GET ${SITE}/guide/macro/cpi`,
            `GET ${SITE}/guide/macro`,
            'indexnow 2',
        ]);
        expect(d.fetch).toHaveBeenCalledWith(
            `${SITE}/api/cron/guide-revalidate`,
            { method: 'PATCH', headers: { authorization: 'Bearer secret' } }
        );
    });

    it('--dry-run은 아무것도 부르지 않고 주소만 찍는다', async () => {
        const { calls, deps: d } = deps();

        const ok = await runPostBatch(
            [published('cpi')],
            { ...OPTIONS, dryRun: true },
            d
        );

        expect(ok).toBe(true);
        expect(calls).toEqual([]);
        const lines = vi.mocked(d.log).mock.calls.map(([line]) => line);
        expect(
            lines.some(line =>
                line.includes(`indexnow ${SITE}/guide/macro/cpi`)
            )
        ).toBe(true);
    });

    it('CRON_SECRET이 없으면 멈추고 손으로 할 순서를 찍는다', async () => {
        const { calls, deps: d } = deps();

        const ok = await runPostBatch(
            [published('cpi')],
            { ...OPTIONS, cronSecret: undefined },
            d
        );

        expect(ok).toBe(false);
        expect(calls).toEqual([]);
        expect(
            vi
                .mocked(d.log)
                .mock.calls.map(([line]) => line)
                .at(-1)
        ).toContain('purge-cdn-cache.sh');
    });

    it('무효화가 실패하면 퍼지·제출을 하지 않는다', async () => {
        const { calls, deps: d } = deps({
            fetch: vi.fn(async () => ({ status: 401 })),
        });

        const ok = await runPostBatch([published('cpi')], OPTIONS, d);

        expect(ok).toBe(false);
        expect(calls).toEqual([]);
        expect(d.purgeCdn).not.toHaveBeenCalled();
        expect(d.submitIndexNow).not.toHaveBeenCalled();
    });

    it('CDN 퍼지를 건너뛰면 제출하지 않고 주소와 수동 순서를 찍는다(성공으로 보고하지 않는다)', async () => {
        const { deps: d } = deps({
            purgeCdn: vi.fn(async () => 'skipped' as const),
        });

        const ok = await runPostBatch([published('cpi')], OPTIONS, d);

        expect(ok).toBe(false);
        expect(d.submitIndexNow).not.toHaveBeenCalled();
        const lines = vi.mocked(d.log).mock.calls.map(([line]) => line);
        expect(lines.some(line => line.includes('2 CDN purge skipped'))).toBe(
            true
        );
        expect(
            lines.some(
                line =>
                    line.includes('4 IndexNow not submitted') &&
                    line.includes('purge-cdn-cache.sh') &&
                    line.includes('/guide/macro/cpi')
            )
        ).toBe(true);
    });

    it('CDN 퍼지가 실패하면 제출하지 않고 false다', async () => {
        const { deps: d } = deps({
            purgeCdn: vi.fn(async () => 'failed' as const),
        });

        expect(await runPostBatch([published('cpi')], OPTIONS, d)).toBe(false);
        expect(d.submitIndexNow).not.toHaveBeenCalled();
    });

    it('허브 HTML에 새 slug 링크가 없으면(옛 페이지) 제출하지 않는다', async () => {
        const { deps: d } = deps({
            fetchText: vi.fn(async () => ({
                status: 200,
                body: '<a href="/guide/macro/fomc">FOMC</a>',
            })),
        });

        expect(await runPostBatch([published('cpi')], OPTIONS, d)).toBe(false);
        expect(d.submitIndexNow).not.toHaveBeenCalled();
        expect(
            vi
                .mocked(d.log)
                .mock.calls.some(([line]) => line.includes('hub check failed'))
        ).toBe(true);
    });

    it('허브 읽기가 던지거나 200이 아니어도 제출하지 않는다', async () => {
        const { deps: d } = deps({
            fetchText: vi.fn(async () => {
                throw new Error('network');
            }),
        });

        expect(await runPostBatch([published('cpi')], OPTIONS, d)).toBe(false);
        expect(d.submitIndexNow).not.toHaveBeenCalled();
    });

    it('데운 뒤에도 200이 아니면 IndexNow에 보내지 않는다', async () => {
        let pageRequests = 0;
        const { deps: d } = deps({
            fetch: vi.fn(async (url: string) => {
                if (url.includes('/api/')) return { status: 200 };
                pageRequests += 1;
                // 데우기 첫 두 요청(1차)은 통과하고, 2차(검증)부터 500이다.
                return { status: pageRequests > 2 ? 500 : 200 };
            }),
        });

        const ok = await runPostBatch([published('cpi')], OPTIONS, d);

        expect(ok).toBe(false);
        expect(d.submitIndexNow).not.toHaveBeenCalled();
    });

    it('운영 호스트·production이 아니면 제출하지 않고 주소만 남긴다', async () => {
        const { deps: d } = deps({ isIndexNowEnabled: () => false });

        const ok = await runPostBatch([published('cpi')], OPTIONS, d);

        expect(ok).toBe(true);
        expect(d.submitIndexNow).not.toHaveBeenCalled();
    });

    it('엔드포인트가 실패하면 false다', async () => {
        const { deps: d } = deps({
            submitIndexNow: vi.fn(async () => ({
                submitted: 2,
                ok: 1,
                failed: 1,
            })),
        });

        expect(await runPostBatch([published('cpi')], OPTIONS, d)).toBe(false);
    });

    it('새로 발행한 글이 없으면 아무 단계도 돌지 않는다', async () => {
        const { calls, deps: d } = deps();

        expect(await runPostBatch([stored('cpi')], OPTIONS, d)).toBe(true);
        expect(calls).toEqual([]);
    });
});
