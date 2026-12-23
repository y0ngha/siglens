const { mockUser, mockRequireKey } = vi.hoisted(() => ({
    mockUser: vi.fn(),
    mockRequireKey: vi.fn(),
}));
vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: mockUser,
}));
vi.mock('@/app/api/v1/authenticate', () => ({ requireApiKey: mockRequireKey }));

import { GET as getOpenApiJson } from '@/app/api/v1/openapi.json/route';
import { GET as getOpenApiYaml } from '@/app/api/v1/openapi.yaml/route';
import { requireDocAccess } from '@/app/api/v1/requireDocAccess';
import { GET as getSkill } from '@/app/api/v1/skill/route';

const OWNER = '11111111-1111-4111-8111-111111111111';
const STRANGER = '99999999-9999-4999-8999-999999999999';
const request = (headers: Record<string, string> = {}): Request =>
    new Request('https://siglens.io/api/v1/skill', { headers });
const unauthorized = (): Response => new Response(null, { status: 401 });

describe('requireDocAccess', () => {
    beforeEach(() => {
        mockUser.mockReset().mockResolvedValue(null);
        mockRequireKey
            .mockReset()
            .mockResolvedValue({ ok: false, response: unauthorized() });
    });

    it('전체 출시 상태에서는 세션도 키도 보지 않고 통과시킨다', async () => {
        vi.stubEnv('PUBLIC_API_ENABLED', 'true');
        await expect(requireDocAccess(request(), {})).resolves.toBeNull();
        expect(mockUser).not.toHaveBeenCalled();
        expect(mockRequireKey).not.toHaveBeenCalled();
    });

    describe('지정 회원 전용 상태', () => {
        beforeEach(() => {
            vi.stubEnv('PUBLIC_API_ENABLED', '');
            vi.stubEnv('PUBLIC_API_OWNER_USER_IDS', OWNER);
        });

        it('지정 회원의 세션이면 키 없이 통과시킨다', async () => {
            mockUser.mockResolvedValue({ id: OWNER });
            await expect(requireDocAccess(request(), {})).resolves.toBeNull();
        });

        it('다른 회원의 세션이면 키 인증 실패 응답을 돌려준다', async () => {
            mockUser.mockResolvedValue({ id: STRANGER });
            const denied = await requireDocAccess(request(), {});
            expect(denied?.status).toBe(401);
        });

        it('세션을 읽지 못하면 401이 아니라 문서 오류 헤더를 실은 503이다', async () => {
            const errorSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => undefined);
            mockUser.mockRejectedValue(new Error('db down'));
            const denied = await requireDocAccess(request(), {
                'X-Robots-Tag': 'noindex',
            });
            expect(errorSpy).toHaveBeenCalledWith(
                '[api/v1 docs] session lookup failed:',
                expect.anything()
            );
            errorSpy.mockRestore();
            expect(denied?.status).toBe(503);
            expect(denied?.headers.get('X-Robots-Tag')).toBe('noindex');
        });

        it('유효한 키가 있으면 통과시킨다', async () => {
            mockRequireKey.mockResolvedValue({ ok: true, principal: {} });
            await expect(
                requireDocAccess(request({ authorization: 'Bearer slk_x' }), {})
            ).resolves.toBeNull();
        });

        it('Authorization이 있으면 지정 회원의 세션이 있어도 키로만 판정한다', async () => {
            mockUser.mockResolvedValue({ id: OWNER });
            const denied = await requireDocAccess(
                request({ authorization: 'Bearer slk_wrong' }),
                {}
            );
            expect(denied?.status).toBe(401);
            expect(mockUser).not.toHaveBeenCalled();
        });

        it.each([
            ['skill', getSkill],
            ['openapi.json', getOpenApiJson],
            ['openapi.yaml', getOpenApiYaml],
        ])(
            '%s 라우트는 신원이 없으면 noindex를 실은 401이다',
            async (_name, get) => {
                const response = await get(request());
                expect(response.status).toBe(401);
                expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
            }
        );

        it.each([
            ['openapi.json', getOpenApiJson],
            ['openapi.yaml', getOpenApiYaml],
        ])(
            '%s 라우트의 401은 브라우저 도구가 읽을 수 있게 CORS 헤더를 싣는다',
            async (_name, get) => {
                const response = await get(request());
                expect(
                    response.headers.get('Access-Control-Allow-Origin')
                ).toBe('*');
            }
        );

        it('지정 회원에게 준 OpenAPI 문서는 닫혀 있는 개발자 페이지를 가리키지 않는다', async () => {
            mockUser.mockResolvedValue({ id: OWNER });
            const response = await getOpenApiJson(request());
            expect(await response.json()).not.toHaveProperty('externalDocs');
        });

        it.each([
            ['openapi.json', getOpenApiJson],
            ['openapi.yaml', getOpenApiYaml],
        ])(
            '%s 라우트가 지정 회원에게 준 문서는 공유 캐시에 남지 않는다',
            async (_name, get) => {
                mockUser.mockResolvedValue({ id: OWNER });
                const response = await get(request());
                expect(response.status).toBe(200);
                expect(response.headers.get('Cache-Control')).toBe('no-store');
            }
        );
    });
});
