vi.mock('@/entities/benchmark/release', async importOriginal => ({
    ...(await importOriginal<typeof import('@/entities/benchmark/release')>()),
    getPublishedBenchmarkRelease: vi.fn(),
}));

vi.mock('@/entities/market-issue/api/marketIssueStaticCache', () => ({
    loadActiveIssueSummaries: vi.fn(async () => []),
}));

import { buildLlmsDocument } from '@/app/api/llms/_lib/buildLlmsDocument';
import {
    LLMS_TXT_CACHE_CONTROL,
    LLMS_TXT_CONTENT_TYPE,
} from '@/app/api/llms/_lib/constants';
import { llmsInputs } from '@/app/api/llms/_lib/llmsInputs';
import { renderLlmsTxt } from '@/app/api/llms/_lib/renderLlmsTxt';
import { GET } from '@/app/api/llms/route';
import release from '@/entities/benchmark/data/release-2026-10.json';
import { assertBenchmarkRelease } from '@/entities/benchmark/lib/assertBenchmarkRelease';
import { getPublishedBenchmarkRelease } from '@/entities/benchmark/release';
import { loadActiveIssueSummaries } from '@/entities/market-issue/api/marketIssueStaticCache';
import { LLMS_TXT_PATH } from '@/shared/config/llmsTxt';
import nextConfig from '../../../../../next.config';

const REAL_RELEASE = assertBenchmarkRelease(release);

function request(host: string): Request {
    return new Request(`https://${host}/api/llms`, { headers: { host } });
}

describe('GET /api/llms', () => {
    beforeEach(() => {
        vi.mocked(getPublishedBenchmarkRelease).mockReturnValue(REAL_RELEASE);
        vi.mocked(loadActiveIssueSummaries).mockResolvedValue([]);
    });

    it('메인 호스트: 200, 헤더 세 개, 메인 안내 파일 본문', async () => {
        const res = await GET(request('siglens.io'));

        expect(res.status).toBe(200);
        expect(res.headers.get('Content-Type')).toBe(LLMS_TXT_CONTENT_TYPE);
        expect(LLMS_TXT_CONTENT_TYPE).toBe('text/plain; charset=utf-8');
        expect(res.headers.get('Cache-Control')).toBe(LLMS_TXT_CACHE_CONTROL);
        expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
        expect((await res.text()).startsWith('# 시그렌즈 (SIGLENS)\n')).toBe(
            true
        );
    });

    it.each(['ai.siglens.io', 'ai.localhost:4300'])(
        '%s는 ai 안내 파일을 받는다',
        async host => {
            const text = await (await GET(request(host))).text();

            expect(text.startsWith('# 시그렌즈 AI (SIGLENS AI)\n')).toBe(true);
        }
    );

    it.each([
        ['siglens.io', 'main'],
        ['ai.siglens.io', 'ai'],
    ] as const)(
        '%s 본문은 빌더와 렌더러를 거친 값 그대로다(조립 경로가 하나)',
        async (host, kind) => {
            const text = await (await GET(request(host))).text();

            expect(text).toBe(
                renderLlmsTxt(buildLlmsDocument(kind, llmsInputs()))
            );
        }
    );

    it('공개 API 게이트는 요청마다 읽는다', async () => {
        vi.stubEnv('PUBLIC_API_ENABLED', 'true');
        const on = await (await GET(request('siglens.io'))).text();
        vi.stubEnv('PUBLIC_API_ENABLED', '');
        const off = await (await GET(request('siglens.io'))).text();

        expect(on).toContain('/developers)');
        expect(off).not.toContain('/developers');
    });

    describe('활성 이슈 구역', () => {
        const issue = (slug: string, indexable: boolean) => ({
            slug,
            titleKo: `${slug} 제목`,
            summaryKo: '첫 문장이에요. 둘째 문장이에요.',
            lastSeen: '2026-12-10T13:00:00.000Z',
            indexable,
        });

        it('색인 대상인 이슈만 메인 본문에 싣는다(요약의 첫 문장이 설명이다)', async () => {
            vi.mocked(loadActiveIssueSummaries).mockResolvedValue([
                issue('fomc-20261210', true),
                issue('thin-20261210', false),
            ]);

            const text = await (await GET(request('siglens.io'))).text();

            expect(text).toContain('## 지금의 주요 이슈');
            expect(text).toContain(
                '[fomc-20261210 제목](https://siglens.io/market/issues/fomc-20261210): 첫 문장이에요.'
            );
            expect(text).not.toContain('thin-20261210');
        });

        it('미국과 한국 이슈를 시장마다 명시해 읽어 한 구역에 싣는다', async () => {
            vi.mocked(loadActiveIssueSummaries).mockImplementation(
                async market =>
                    market === 'kr'
                        ? [issue('bok-20261210', true)]
                        : [issue('fomc-20261210', true)]
            );

            const text = await (await GET(request('siglens.io'))).text();

            expect(loadActiveIssueSummaries).toHaveBeenCalledWith('us');
            expect(loadActiveIssueSummaries).toHaveBeenCalledWith('kr');
            expect(text.indexOf('fomc-20261210')).toBeLessThan(
                text.indexOf('bok-20261210')
            );
            expect(text.match(/market\/issues\/fomc-20261210/g)).toHaveLength(
                1
            );
            expect(text.match(/market\/issues\/bok-20261210/g)).toHaveLength(1);
        });

        it('색인 대상이 없으면 구역 자체가 없다', async () => {
            vi.mocked(loadActiveIssueSummaries).mockResolvedValue([
                issue('thin-20261210', false),
            ]);

            const text = await (await GET(request('siglens.io'))).text();

            expect(text).not.toContain('지금의 주요 이슈');
        });

        it('ai 호스트는 이슈를 읽지도 싣지도 않는다', async () => {
            vi.mocked(loadActiveIssueSummaries).mockClear();
            vi.mocked(loadActiveIssueSummaries).mockResolvedValue([
                issue('fomc-20261210', true),
            ]);

            const text = await (await GET(request('ai.siglens.io'))).text();

            expect(text).not.toContain('market/issues');
            expect(loadActiveIssueSummaries).not.toHaveBeenCalled();
        });

        it('읽다가 던져도 이슈 구역만 빠지고 본문은 나간다', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            vi.mocked(loadActiveIssueSummaries).mockRejectedValue(
                new Error('db')
            );

            const res = await GET(request('siglens.io'));

            expect(res.status).toBe(200);
            expect(await res.text()).not.toContain('지금의 주요 이슈');
        });
    });

    it('벤치마크가 공개 전이면 두 호스트 모두 벤치마크 줄이 없다', async () => {
        vi.mocked(getPublishedBenchmarkRelease).mockReturnValue(null);

        const texts = await Promise.all(
            ['siglens.io', 'ai.siglens.io'].map(async host =>
                (await GET(request(host))).text()
            )
        );

        texts.forEach(text => {
            expect(text).not.toContain('/benchmark');
            expect(text).not.toContain('.zip');
        });
    });
});

describe('nextConfig llms.txt rewrite', () => {
    it('공개 /llms.txt를 API 라우트로 보낸다', async () => {
        const rewrites = await nextConfig.rewrites?.();

        expect(rewrites).toContainEqual({
            source: '/llms.txt',
            destination: '/api/llms',
        });
    });

    it('rewrite 출처가 경로 상수와 같다', async () => {
        const rewrites = await nextConfig.rewrites?.();

        expect(rewrites).toContainEqual(
            expect.objectContaining({ source: LLMS_TXT_PATH })
        );
    });
});
