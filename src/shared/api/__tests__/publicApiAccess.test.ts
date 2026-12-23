import {
    canUsePublicApi,
    isPublicApiReachable,
} from '@/shared/api/publicApiAccess';

const OWNER = '11111111-1111-4111-8111-111111111111';
const SECOND_OWNER = '22222222-2222-4222-8222-222222222222';
const STRANGER = '99999999-9999-4999-8999-999999999999';

describe('공개 API 접근 판정', () => {
    describe('출시 플래그가 켜진 상태', () => {
        beforeEach(() => {
            vi.stubEnv('PUBLIC_API_ENABLED', 'true');
            vi.stubEnv('PUBLIC_API_OWNER_USER_IDS', undefined);
        });

        it('지정 회원이 없어도 닿을 수 있다', () => {
            expect(isPublicApiReachable()).toBe(true);
        });

        it('어떤 회원이든 쓸 수 있다', () => {
            expect(canUsePublicApi(STRANGER)).toBe(true);
        });
    });

    describe('출시 플래그가 꺼지고 지정 회원이 있는 상태', () => {
        beforeEach(() => {
            vi.stubEnv('PUBLIC_API_ENABLED', '');
            vi.stubEnv(
                'PUBLIC_API_OWNER_USER_IDS',
                ` ${OWNER.toUpperCase()} , ${SECOND_OWNER}`
            );
        });

        it('닿을 수 있다', () => {
            expect(isPublicApiReachable()).toBe(true);
        });

        it.each([OWNER, SECOND_OWNER])('지정 회원 %s은 쓸 수 있다', userId => {
            expect(canUsePublicApi(userId)).toBe(true);
        });

        it('지정되지 않은 회원은 쓸 수 없다', () => {
            expect(canUsePublicApi(STRANGER)).toBe(false);
        });
    });

    describe('출시 플래그가 꺼지고 유효한 지정 회원이 없는 상태', () => {
        it.each([undefined, '', ' , ', 'true', '*', `${OWNER}x`])(
            '값이 %j이면 아무도 쓸 수 없다',
            raw => {
                vi.stubEnv('PUBLIC_API_ENABLED', '');
                vi.stubEnv('PUBLIC_API_OWNER_USER_IDS', raw);
                expect([
                    isPublicApiReachable(),
                    canUsePublicApi(OWNER),
                    canUsePublicApi(raw ?? ''),
                ]).toEqual([false, false, false]);
            }
        );
    });
});
