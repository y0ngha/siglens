const { mockHas, mockUser, mockGetDb } = vi.hoisted(() => ({
    mockHas: vi.fn(),
    mockUser: vi.fn(),
    mockGetDb: vi.fn(() => ({ db: {}, sql: () => null })),
}));
vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: () => mockUser(),
}));
vi.mock('@/shared/db/client', () => ({ getDatabaseClient: mockGetDb }));
vi.mock('../api', () => ({
    DrizzleFeedbackRepository: function () {
        return { hasMemberVoc: mockHas };
    },
}));

import { hasMemberVocAction } from '../actions/hasMemberVocAction';

describe('hasMemberVocAction', () => {
    let errorSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        vi.clearAllMocks();
        errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => errorSpy.mockRestore());

    it('비회원은 DB를 부르지 않고 false 다', async () => {
        mockUser.mockResolvedValue(null);

        expect(await hasMemberVocAction()).toEqual({
            ok: true,
            alreadyRated: false,
        });
        expect(mockGetDb).not.toHaveBeenCalled();
        expect(mockHas).not.toHaveBeenCalled();
    });

    it.each([true, false])('회원은 저장소 결과(%s)를 돌려준다', async rated => {
        mockUser.mockResolvedValue({ id: 'u-1' });
        mockHas.mockResolvedValue(rated);

        expect(await hasMemberVocAction()).toEqual({
            ok: true,
            alreadyRated: rated,
        });
        expect(mockHas).toHaveBeenCalledWith('u-1');
    });

    it('DB 오류는 던지지 않고 ok:false 로 돌려준다', async () => {
        mockUser.mockResolvedValue({ id: 'u-1' });
        mockHas.mockRejectedValue(new Error('db lost'));

        expect(await hasMemberVocAction()).toEqual({ ok: false });
        expect(errorSpy).toHaveBeenCalled();
    });

    it('세션 확인이 실패해도 ok:false 다', async () => {
        mockUser.mockRejectedValue(new Error('redis down'));

        expect(await hasMemberVocAction()).toEqual({ ok: false });
    });
});
