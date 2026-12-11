const { revalidateTag } = vi.hoisted(() => ({ revalidateTag: vi.fn() }));

vi.mock('next/cache', () => ({ revalidateTag }));

import { PATCH } from '@/app/api/cron/guide-revalidate/route';
import { GUIDE_CACHE_TAG } from '@/entities/guide/api';

const request = (authorization?: string) =>
    new Request('https://siglens.io/api/cron/guide-revalidate', {
        method: 'PATCH',
        headers: authorization === undefined ? {} : { authorization },
    });

describe('PATCH /api/cron/guide-revalidate', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubEnv('CRON_SECRET', 'secret-secret-secret-secret-secret');
    });
    afterEach(() => vi.unstubAllEnvs());

    it('맞는 비밀값이면 가이드 태그를 즉시(max) 무효화하고 200이다', async () => {
        const response = PATCH(
            request('Bearer secret-secret-secret-secret-secret')
        );

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ revalidated: GUIDE_CACHE_TAG });
        expect(revalidateTag).toHaveBeenCalledWith(GUIDE_CACHE_TAG, 'max');
    });

    it('헤더가 없거나 틀리면 401이고 아무것도 무효화하지 않는다', () => {
        expect(PATCH(request()).status).toBe(401);
        expect(PATCH(request('Bearer wrong')).status).toBe(401);
        expect(revalidateTag).not.toHaveBeenCalled();
    });

    it('CRON_SECRET이 비어 있으면 빈 Bearer도 거부한다(fail-closed)', () => {
        vi.stubEnv('CRON_SECRET', '');

        expect(PATCH(request('Bearer ')).status).toBe(401);
        expect(revalidateTag).not.toHaveBeenCalled();
    });
});
