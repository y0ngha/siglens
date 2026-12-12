const request = vi.hoisted(() => vi.fn());
vi.mock('@/features/mail-alert/lib/alertTopicSwitchRequest', () => ({
    requestAlertTopicSwitch: request,
}));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type {
    FearGreedMailAlertState,
    MailAlertFearGreedMarket,
} from '@/entities/mail-alert/model';
import {
    fearGreedMutationKey,
    useFearGreedAlertSwitch,
} from '@/features/mail-alert/hooks/useFearGreedAlertSwitch';
import {
    getGuestAlertKnown,
    setGuestAlertKnown,
} from '@/features/mail-alert/lib/guestAlertIdentity';
import { QUERY_KEYS } from '@/shared/config/queryConfig';
import { koMessage } from '@/shared/test-utils/koMessage';

const EXTREME = ['EXTREME_FEAR', 'EXTREME_GREED'] as const;
const KEY = QUERY_KEYS.mailAlertFearGreedState('us,kr', 'member');
const SAVED = { kind: 'saved' } as const;
const FAILED = { kind: 'failed', status: 'unavailable' } as const;

function ready(
    zones: Extract<FearGreedMailAlertState, { status: 'ready' }>['zones'],
    owner: 'member' | 'guest' = 'member'
): FearGreedMailAlertState {
    return { status: 'ready', owner, maskedEmail: 'm***@example.com', zones };
}

function setup(
    initial: FearGreedMailAlertState | undefined,
    targets: readonly MailAlertFearGreedMarket[] = ['kr']
) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    if (initial !== undefined) client.setQueryData(KEY, initial);
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const onNotice = vi.fn();
    const onGuestStopped = vi.fn();
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const hook = renderHook(
        () =>
            useFearGreedAlertSwitch({
                markets: ['us', 'kr'],
                targets,
                queryKey: KEY,
                onNotice,
                onGuestStopped,
            }),
        { wrapper }
    );
    const data = () => client.getQueryData<FearGreedMailAlertState>(KEY);
    return { ...hook, client, invalidate, onNotice, onGuestStopped, data };
}

beforeEach(() => {
    vi.clearAllMocks();
    setGuestAlertKnown(false);
});

describe('fearGreedMutationKey', () => {
    it('패널의 시장을 이은 값으로 키를 만든다(같은 패널의 저장끼리 센다)', () => {
        expect(fearGreedMutationKey(['us', 'kr'])).toEqual([
            'mail-alert-fear-greed-switch',
            'us,kr',
        ]);
    });
});

describe('useFearGreedAlertSwitch', () => {
    it('누르자마자 이 스위치의 시장만 바꿔 보인다(저장 전)', async () => {
        request.mockReturnValue(new Promise(() => {}));
        const { result, data } = setup(ready({ us: ['FEAR'], kr: [] }));

        act(() => result.current.toggle(true));

        await waitFor(() =>
            expect(data()).toEqual(ready({ us: ['FEAR'], kr: EXTREME }))
        );
        expect(result.current.pending).toBe(true);
    });

    it('저장이 진행 중이면 다시 눌러도 요청이 겹치지 않는다', async () => {
        request.mockReturnValue(new Promise(() => {}));
        const { result } = setup(ready({ us: [], kr: [] }));

        await act(async () => result.current.toggle(true));
        await waitFor(() => expect(result.current.pending).toBe(true));
        await act(async () => result.current.toggle(false));

        expect(request).toHaveBeenCalledTimes(1);
    });

    it('시장 여럿을 차례로 켜고, 앞 시장이 실패하면 뒤 시장은 요청하지 않는다', async () => {
        request.mockResolvedValueOnce(FAILED);
        const { result, onNotice } = setup(ready({ us: [], kr: [] }), [
            'us',
            'kr',
        ]);

        act(() => result.current.toggle(true));

        await waitFor(() =>
            expect(onNotice).toHaveBeenCalledWith({
                tone: 'error',
                text: koMessage('features.mail-alert.errUnavailable'),
            })
        );
        expect(request).toHaveBeenCalledTimes(1);
        expect(request).toHaveBeenCalledWith(
            { kind: 'fear_greed', market: 'us' },
            true
        );
    });

    it('대상 시장이 없으면 요청 없이 저장된 것으로 본다', async () => {
        const { result, onNotice } = setup(ready({ us: [], kr: [] }), []);

        act(() => result.current.toggle(true));

        await waitFor(() =>
            expect(onNotice).toHaveBeenCalledWith({
                tone: 'ok',
                text: koMessage('features.mail-alert.turnedOn'),
            })
        );
        expect(request).not.toHaveBeenCalled();
    });

    it('실패하면 이 스위치의 시장만 되돌리고, 그사이 바뀐 다른 시장은 그대로 둔다', async () => {
        let fail: (value: typeof FAILED) => void = () => {};
        request.mockReturnValue(
            new Promise(resolve => {
                fail = resolve;
            })
        );
        const { result, client, data } = setup(ready({ us: [], kr: [] }));
        act(() => result.current.toggle(true));
        await waitFor(() => expect(result.current.pending).toBe(true));
        // 저장을 기다리는 동안 다른 시장 줄이 바뀌었다.
        client.setQueryData<FearGreedMailAlertState>(KEY, current =>
            current?.status === 'ready'
                ? { ...current, zones: { ...current.zones, us: ['GREED'] } }
                : current
        );

        await act(async () => fail(FAILED));

        await waitFor(() =>
            expect(data()).toEqual(ready({ us: ['GREED'], kr: [] }))
        );
    });

    it('요청이 던지면 되돌리고 쓸 수 없다고 알린다', async () => {
        request.mockRejectedValue(new Error('network'));
        const { result, onNotice, data } = setup(ready({ us: [], kr: [] }));

        act(() => result.current.toggle(true));

        await waitFor(() =>
            expect(onNotice).toHaveBeenCalledWith({
                tone: 'error',
                text: koMessage('features.mail-alert.errUnavailable'),
            })
        );
        expect(data()).toEqual(ready({ us: [], kr: [] }));
    });

    it('비회원이 마지막 시장을 꺼 구독이 끝나면 이 탭의 비회원 표시를 지우고 처음 상태로 돌린다', async () => {
        setGuestAlertKnown(true);
        request.mockResolvedValue({ kind: 'stopped' });
        const { result, onGuestStopped, data, invalidate } = setup(
            ready({ us: [], kr: EXTREME }, 'guest')
        );

        act(() => result.current.toggle(false));

        await waitFor(() => expect(onGuestStopped).toHaveBeenCalledTimes(1));
        expect(getGuestAlertKnown()).toBe(false);
        expect(data()).toEqual({ status: 'new', accountEmail: null });
        expect(invalidate).not.toHaveBeenCalled();
    });

    it('회원은 마지막 시장을 꺼도 처음으로 돌리지 않고 서버 값으로 맞춘다', async () => {
        request.mockResolvedValue({ kind: 'stopped' });
        const { result, onGuestStopped, invalidate } = setup(
            ready({ us: [], kr: EXTREME })
        );

        act(() => result.current.toggle(false));

        await waitFor(() =>
            expect(invalidate).toHaveBeenCalledWith({ queryKey: KEY })
        );
        expect(onGuestStopped).not.toHaveBeenCalled();
    });

    it('같은 패널의 다른 저장이 진행 중이면 다시 맞추지 않는다(마지막 저장이 맞춘다)', async () => {
        const { result, client, invalidate } = setup(ready({ us: [], kr: [] }));
        let finishFirst: (value: typeof SAVED) => void = () => {};
        request.mockReturnValueOnce(
            new Promise(resolve => {
                finishFirst = resolve;
            })
        );
        act(() => result.current.toggle(true));
        await waitFor(() => expect(result.current.pending).toBe(true));
        // 같은 키로 진행 중인 다른 저장(다른 시장 줄)을 흉내 낸다.
        const other = client.getMutationCache().build(client, {
            mutationKey: fearGreedMutationKey(['us', 'kr']),
            mutationFn: () => new Promise(() => {}),
        });
        void other.execute(undefined);

        await act(async () => finishFirst(SAVED));

        await waitFor(() => expect(result.current.pending).toBe(false));
        expect(invalidate).not.toHaveBeenCalled();
    });

    it('비회원이 켜기만 했으면(구독이 끝나지 않음) 비회원 표시를 지우지 않고 서버 값으로 맞춘다', async () => {
        setGuestAlertKnown(true);
        request.mockResolvedValue(SAVED);
        const { result, onGuestStopped, invalidate } = setup(
            ready({ us: [], kr: [] }, 'guest')
        );

        act(() => result.current.toggle(true));

        await waitFor(() =>
            expect(invalidate).toHaveBeenCalledWith({ queryKey: KEY })
        );
        expect(onGuestStopped).not.toHaveBeenCalled();
        expect(getGuestAlertKnown()).toBe(true);
    });

    it('상태를 아직 읽지 못했으면 낙관적 값 없이 저장만 하고 알린다', async () => {
        request.mockResolvedValue({ kind: 'stopped' });
        const { result, onNotice, onGuestStopped, data } = setup(undefined);

        act(() => result.current.toggle(false));

        await waitFor(() =>
            expect(onNotice).toHaveBeenCalledWith({
                tone: 'ok',
                text: koMessage('features.mail-alert.turnedOff'),
            })
        );
        expect(onGuestStopped).not.toHaveBeenCalled();
        expect(data()).toBeUndefined();
        // 저장 뒤 처리가 깨져 실패 알림이 뒤따르지 않는다.
        await waitFor(() => expect(result.current.pending).toBe(false));
        expect(onNotice).toHaveBeenCalledTimes(1);
    });

    it('저장을 기다리는 사이 패널이 처음(new)으로 바뀌었으면 실패해도 이전 ready로 되살리지 않는다', async () => {
        let fail: (value: typeof FAILED) => void = () => {};
        request.mockReturnValue(
            new Promise(resolve => {
                fail = resolve;
            })
        );
        const { result, client, data } = setup(ready({ us: [], kr: [] }));
        act(() => result.current.toggle(true));
        await waitFor(() => expect(result.current.pending).toBe(true));
        const stopped: FearGreedMailAlertState = {
            status: 'new',
            accountEmail: null,
        };
        client.setQueryData(KEY, stopped);

        await act(async () => fail(FAILED));

        await waitFor(() => expect(result.current.pending).toBe(false));
        expect(data()).toEqual({ status: 'new', accountEmail: null });
    });
});
