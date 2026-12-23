/**
 * 지정 회원 전용 상태(`PUBLIC_API_OWNER_USER_IDS`)에서 키·기본 모델 서버 액션은 지정된 회원에게만 열린다.
 * 다른 회원이 직접 호출하면 DB를 건드리기 전에 거절한다.
 */
const { getUser, getDb, revalidate, listActiveByUser, findApiDefaultModel } =
    vi.hoisted(() => ({
        getUser: vi.fn(),
        getDb: vi.fn(),
        revalidate: vi.fn(),
        listActiveByUser: vi.fn(),
        findApiDefaultModel: vi.fn(),
    }));
vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: getUser,
}));
vi.mock('@/shared/db/client', () => ({ getDatabaseClient: getDb }));
vi.mock('next/cache', () => ({ revalidatePath: revalidate }));
vi.mock('@/entities/siglens-api-key/api', () => ({
    DrizzleSiglensApiKeyRepository: class {
        listActiveByUser = listActiveByUser;
        findApiDefaultModel = findApiDefaultModel;
    },
}));

import { createSiglensApiKeyAction } from '@/entities/siglens-api-key/actions/createSiglensApiKeyAction';
import { getApiDefaultModelAction } from '@/entities/siglens-api-key/actions/getApiDefaultModelAction';
import { listSiglensApiKeysAction } from '@/entities/siglens-api-key/actions/listSiglensApiKeysAction';
import { revokeSiglensApiKeyAction } from '@/entities/siglens-api-key/actions/revokeSiglensApiKeyAction';
import { setApiDefaultModelAction } from '@/entities/siglens-api-key/actions/setApiDefaultModelAction';
import { makeFormData } from '@/shared/test-utils/makeFormData';

const OWNER = '11111111-1111-4111-8111-111111111111';
const STRANGER = '99999999-9999-4999-8999-999999999999';

describe('지정 회원 전용 상태의 키·기본 모델 액션', () => {
    beforeEach(() => {
        vi.stubEnv('PUBLIC_API_ENABLED', '');
        vi.stubEnv('PUBLIC_API_OWNER_USER_IDS', OWNER);
        vi.resetAllMocks();
        getDb.mockReturnValue({ db: {} });
    });

    describe('지정되지 않은 회원', () => {
        beforeEach(() => {
            getUser.mockResolvedValue({ id: STRANGER, emailVerified: true });
        });

        it.each([
            [
                '발급',
                () =>
                    createSiglensApiKeyAction(
                        { status: 'idle' },
                        makeFormData({ name: '내 에이전트' })
                    ),
            ],
            [
                '폐기',
                () =>
                    revokeSiglensApiKeyAction(
                        { status: 'idle' },
                        makeFormData({
                            keyId: '33333333-3333-4333-8333-333333333333',
                        })
                    ),
            ],
            [
                '기본 모델 저장',
                () =>
                    setApiDefaultModelAction(
                        { status: 'idle' },
                        makeFormData({ model: '' })
                    ),
            ],
        ])(
            '%s은 DB를 건드리지 않고 not_available로 거절한다',
            async (_name, run) => {
                await expect(run()).resolves.toMatchObject({
                    status: 'error',
                    code: 'not_available',
                });
                expect(getDb).not.toHaveBeenCalled();
            }
        );

        it('키 목록은 비어 있고 기본 모델은 null이며 DB를 읽지 않는다', async () => {
            await expect(listSiglensApiKeysAction()).resolves.toEqual([]);
            await expect(getApiDefaultModelAction()).resolves.toBeNull();
            expect(getDb).not.toHaveBeenCalled();
        });
    });

    describe('지정된 회원', () => {
        beforeEach(() => {
            getUser.mockResolvedValue({ id: OWNER, emailVerified: true });
        });

        it('자기 키 목록을 읽는다', async () => {
            listActiveByUser.mockResolvedValue([{ id: 'k1' }]);
            await expect(listSiglensApiKeysAction()).resolves.toEqual([
                { id: 'k1' },
            ]);
            expect(listActiveByUser).toHaveBeenCalledWith(OWNER);
        });

        it('자기 기본 모델을 읽는다', async () => {
            findApiDefaultModel.mockResolvedValue('gemini-3.8-flash');
            await expect(getApiDefaultModelAction()).resolves.toBe(
                'gemini-3.8-flash'
            );
            expect(findApiDefaultModel).toHaveBeenCalledWith(OWNER);
        });
    });
});
