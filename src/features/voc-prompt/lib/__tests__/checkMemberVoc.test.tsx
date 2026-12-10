const { mockHasMemberVoc } = vi.hoisted(() => ({ mockHasMemberVoc: vi.fn() }));
vi.mock('@/entities/feedback/actions/hasMemberVocAction', () => ({
    hasMemberVocAction: mockHasMemberVoc,
}));

import { checkMemberVoc } from '../checkMemberVoc';

describe('checkMemberVoc', () => {
    beforeEach(() => {
        mockHasMemberVoc.mockReset();
    });
    afterEach(() => {
        document.cookie = 'siglens_auth=; max-age=0';
    });

    it('로그인 힌트가 없으면 액션 없이 동기로 guest를 돌려준다', () => {
        expect(checkMemberVoc()).toBe('guest');
        expect(mockHasMemberVoc).not.toHaveBeenCalled();
    });

    describe('로그인 힌트가 있을 때', () => {
        beforeEach(() => {
            document.cookie = 'siglens_auth=1';
        });

        it('이미 남겼으면 rated', async () => {
            mockHasMemberVoc.mockResolvedValue({
                ok: true,
                alreadyRated: true,
            });
            await expect(checkMemberVoc()).resolves.toBe('rated');
        });

        it('안 남겼으면 not_rated', async () => {
            mockHasMemberVoc.mockResolvedValue({
                ok: true,
                alreadyRated: false,
            });
            await expect(checkMemberVoc()).resolves.toBe('not_rated');
        });

        it('조회 실패는 unknown', async () => {
            mockHasMemberVoc.mockResolvedValue({ ok: false });
            await expect(checkMemberVoc()).resolves.toBe('unknown');
        });

        it('액션이 던져도 unknown', async () => {
            mockHasMemberVoc.mockRejectedValue(new Error('network'));
            await expect(checkMemberVoc()).resolves.toBe('unknown');
        });
    });
});
