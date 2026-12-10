const mocks = vi.hoisted(() => ({
    db: { marker: 'db' },
    unpublish: vi.fn(),
    secret: vi.fn(),
    revalidateTag: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidateTag: mocks.revalidateTag }));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: mocks.db })),
}));
vi.mock('@/entities/email-report/emailReportSecret', () => ({
    readEmailReportSecret: mocks.secret,
}));
vi.mock('@/entities/macro-explainer/api/generatedGuideRepository', () => ({
    DrizzleGeneratedGuideRepository: vi.fn().mockImplementation(function () {
        return { unpublish: mocks.unpublish };
    }),
}));

import { GET, POST } from '@/app/api/explainer/unpublish/route';
import { GUIDE_CACHE_TAG } from '@/entities/guide/api';
import { buildUnpublishUrl } from '@/entities/macro-explainer/lib/unpublishLink';

const SECRET = 'route-secret-route-secret-route-secret';
const SITE = 'https://siglens.io';

function validUrl(slug = 'cpi', now = new Date()): string {
    return buildUnpublishUrl(SITE, SECRET, slug, now);
}

const get = (url: string) => GET(new Request(url));
const post = (url: string) => POST(new Request(url, { method: 'POST' }));

describe('/api/explainer/unpublish', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.secret.mockReturnValue(SECRET);
        mocks.unpublish.mockResolvedValue(true);
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    describe('GET (확인 화면)', () => {
        it('유효한 링크는 slug와 내리기 버튼(같은 주소로 POST)을 보여 주고 아무것도 바꾸지 않는다', async () => {
            const url = validUrl();

            const res = get(url);
            const html = await res.text();

            expect(res.status).toBe(200);
            expect(html).toContain('<code>cpi</code>');
            expect(html).toMatch(
                /<form method="post" action="\/api\/explainer\/unpublish\?slug=cpi&amp;exp=\d+&amp;sig=/
            );
            expect(mocks.unpublish).not.toHaveBeenCalled();
            expect(mocks.revalidateTag).not.toHaveBeenCalled();
        });

        it('캐시·색인·리퍼러로 새지 않게 헤더를 건다', () => {
            const res = get(validUrl());

            expect(res.headers.get('cache-control')).toBe('no-store');
            expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
            expect(res.headers.get('referrer-policy')).toBe('no-referrer');
            expect(res.headers.get('content-type')).toContain('text/html');
        });

        it('서명이 틀리거나 slug가 바뀌면 403이다', async () => {
            const tampered = validUrl().replace('slug=cpi', 'slug=fomc');

            const res = get(tampered);

            expect(res.status).toBe(403);
            expect(await res.text()).toContain('링크를 열 수 없어요');
        });

        it('기한이 지난 링크는 403이다', () => {
            const old = validUrl('cpi', new Date('2026-01-01T00:00:00Z'));

            expect(get(old).status).toBe(403);
        });

        it('서명 비밀값이 없으면 403이다(fail closed)', () => {
            mocks.secret.mockReturnValue(null);

            expect(get(validUrl()).status).toBe(403);
        });

        it('파라미터가 없는 요청은 403이다', () => {
            expect(get(`${SITE}/api/explainer/unpublish`).status).toBe(403);
        });
    });

    describe('POST (내리기)', () => {
        it('유효한 링크면 생성 해설을 내리고 가이드 캐시를 비운다', async () => {
            const res = await post(validUrl());

            expect(res.status).toBe(200);
            expect(await res.text()).toContain('내렸어요');
            expect(mocks.unpublish).toHaveBeenCalledWith(
                'cpi',
                expect.any(Date)
            );
            expect(mocks.revalidateTag).toHaveBeenCalledWith(
                GUIDE_CACHE_TAG,
                'max'
            );
        });

        it('이미 내렸거나 시드 글이면 그렇게 알리고 캐시는 건드리지 않는다', async () => {
            mocks.unpublish.mockResolvedValue(false);

            const res = await post(validUrl());

            expect(res.status).toBe(200);
            expect(await res.text()).toContain('이미 내렸거나 없는 글이에요');
            expect(mocks.revalidateTag).not.toHaveBeenCalled();
        });

        it('서명이 틀리면 DB에 닿지 않고 403이다', async () => {
            const res = await post(validUrl().replace('sig=', 'sig=AAAA'));

            expect(res.status).toBe(403);
            expect(mocks.unpublish).not.toHaveBeenCalled();
        });

        it('비밀값이 없으면 DB에 닿지 않고 403이다', async () => {
            mocks.secret.mockReturnValue(null);

            const res = await post(validUrl());

            expect(res.status).toBe(403);
            expect(mocks.unpublish).not.toHaveBeenCalled();
        });

        it('DB가 던지면 503이고 같은 링크를 다시 열라고 안내한다', async () => {
            mocks.unpublish.mockRejectedValue(new Error('db down'));

            const res = await post(validUrl());

            expect(res.status).toBe(503);
            expect(await res.text()).toContain('다시 열어 주세요');
            expect(mocks.revalidateTag).not.toHaveBeenCalled();
        });
    });
});
