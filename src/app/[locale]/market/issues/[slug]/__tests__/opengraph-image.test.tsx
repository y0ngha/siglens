// @vitest-environment node
const { mockImageResponse, mocks } = vi.hoisted(() => ({
    mockImageResponse: vi.fn(),
    mocks: { resolveIssue: vi.fn() },
}));

vi.mock('server-only', () => ({}));
vi.mock('next/og', () => ({
    ImageResponse: vi.fn().mockImplementation(function (
        jsx: unknown,
        opts: unknown
    ) {
        mockImageResponse(jsx, opts);
        return {};
    }),
}));
vi.mock('@/entities/og-image/server/loadOgFont', () => ({
    loadOgFont: vi.fn().mockResolvedValue(null),
}));
vi.mock('@/app/[locale]/market/issues/[slug]/_lib/resolveIssue', () => mocks);

import {
    ISSUE_SLUG,
    ISSUE_TITLE,
    issueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import Image from '../opengraph-image';

const params = { params: Promise.resolve({ locale: 'ko', slug: ISSUE_SLUG }) };

describe('이슈 opengraph-image', () => {
    beforeEach(() => {
        mockImageResponse.mockClear();
        mocks.resolveIssue.mockReset();
    });

    it('공개 날짜(브리프 검증 시각), 제목, 시장 반응을 그린다', async () => {
        mocks.resolveIssue.mockResolvedValue({
            kind: 'found',
            data: { issue: issueRecord(), articles: [] },
        });

        await Image(params);

        const out = JSON.stringify(mockImageResponse.mock.lastCall?.[0]);
        // 브리프 검증 2026-12-10T14:00Z = 한국 12월 10일 23:00
        expect(out).toContain('2026년 12월 10일');
        expect(out).toContain(ISSUE_TITLE);
        expect(out).toContain('-0.9%');
        expect(out).toContain('+8bp');
    });

    it('읽기에 실패하면 503과 Retry-After 300, no-store를 낸다', async () => {
        mocks.resolveIssue.mockResolvedValue({ kind: 'degraded' });

        const response = await Image(params);

        expect(response).toBeInstanceOf(Response);
        expect((response as Response).status).toBe(503);
        expect((response as Response).headers.get('retry-after')).toBe('300');
        expect((response as Response).headers.get('cache-control')).toBe(
            'no-store'
        );
        expect(mockImageResponse).not.toHaveBeenCalled();
    });

    it('1200x630으로 그리고 CDN이 캐시할 수 있는 헤더를 붙인다', async () => {
        mocks.resolveIssue.mockResolvedValue({
            kind: 'found',
            data: { issue: issueRecord(), articles: [] },
        });

        await Image(params);

        const [, opts] = mockImageResponse.mock.lastCall as [
            unknown,
            { width: number; height: number; headers: Record<string, string> },
        ];
        expect([opts.width, opts.height]).toEqual([1200, 630]);
        expect(opts.headers['cache-control']).toMatch(/s-maxage=\d+/);
    });
});
