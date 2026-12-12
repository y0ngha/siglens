const launched = vi.hoisted(() => ({ value: true }));
const state = vi.hoisted(() => vi.fn());
vi.mock('@/entities/auth/hooks/useAuthHint', () => ({ useAuthHint: vi.fn() }));
vi.mock(
    '@/entities/mail-alert/actions/getFearGreedMailAlertStateAction',
    () => ({
        getFearGreedMailAlertStateAction: state,
    })
);
vi.mock(
    '@/entities/mail-alert/lib/mailAlertConstants',
    async importOriginal => ({
        ...(await importOriginal<object>()),
        isMailAlertLaunched: () => launched.value,
    })
);

import { renderHook, waitFor } from '@testing-library/react';
import { useAuthHint } from '@/entities/auth/hooks/useAuthHint';
import { useFearGreedAlertState } from '@/features/mail-alert/hooks/useFearGreedAlertState';
import {
    getGuestAlertKnown,
    setGuestAlertKnown,
} from '@/features/mail-alert/lib/guestAlertIdentity';
import { QUERY_KEYS } from '@/shared/config/queryConfig';
import { createQueryWrapper } from './support';

function read(requested: boolean) {
    return renderHook(
        () => useFearGreedAlertState(['us', 'kr'], { requested }),
        { wrapper: createQueryWrapper() }
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    launched.value = true;
    vi.mocked(useAuthHint).mockReturnValue(false);
    setGuestAlertKnown(false);
});

describe('useFearGreedAlertState', () => {
    it('누가 받는지 알 길이 없으면(회원 아님, 알아본 비회원 아님, 패널 안 엶) 묻지 않는다', () => {
        read(false);

        expect(state).not.toHaveBeenCalled();
    });

    it('공개 전이면 패널을 열어도 묻지 않는다', () => {
        launched.value = false;
        read(true);

        expect(state).not.toHaveBeenCalled();
    });

    it('회원 힌트가 있으면 시장 배열로 묻고, 키는 시장과 회원 구분으로 나뉜다', async () => {
        vi.mocked(useAuthHint).mockReturnValue(true);
        state.mockResolvedValue({ status: 'unavailable' });
        const { result } = read(false);

        await waitFor(() =>
            expect(state).toHaveBeenCalledWith({ markets: ['us', 'kr'] })
        );
        expect(result.current.queryKey).toEqual(
            QUERY_KEYS.mailAlertFearGreedState('us,kr', 'member')
        );
    });

    it('이 탭에서 알아본 비회원이면 패널을 열지 않아도 묻는다', async () => {
        setGuestAlertKnown(true);
        state.mockResolvedValue({ status: 'unavailable' });
        read(false);

        await waitFor(() => expect(state).toHaveBeenCalledTimes(1));
    });

    it('서버가 이 브라우저의 비회원 주소를 알아보면 이 탭이 기억한다', async () => {
        state.mockResolvedValue({
            status: 'ready',
            owner: 'guest',
            maskedEmail: 'g***@example.com',
            zones: { us: [], kr: [] },
        });
        const { result } = read(true);

        await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
        expect(getGuestAlertKnown()).toBe(true);
    });

    it('회원 상태는 비회원 표시를 켜지 않는다', async () => {
        state.mockResolvedValue({
            status: 'ready',
            owner: 'member',
            maskedEmail: 'm***@example.com',
            zones: { us: [], kr: [] },
        });
        const { result } = read(true);

        await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
        expect(getGuestAlertKnown()).toBe(false);
    });

    it('처음(new)이면 이 탭의 비회원 표시를 지운다', async () => {
        setGuestAlertKnown(true);
        state.mockResolvedValue({ status: 'new', accountEmail: null });
        const { result } = read(true);

        await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
        expect(getGuestAlertKnown()).toBe(false);
    });
});
