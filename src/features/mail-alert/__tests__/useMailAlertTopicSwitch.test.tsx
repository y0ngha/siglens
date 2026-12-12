const request = vi.hoisted(() => vi.fn());
vi.mock('@/features/mail-alert/lib/alertTopicSwitchRequest', () => ({
    requestAlertTopicSwitch: request,
}));
const showToast = vi.hoisted(() => vi.fn());
vi.mock('@/shared/ui/ToastProvider', () => ({
    useToast: () => ({ showToast, dismiss: vi.fn() }),
}));

import { act, renderHook, waitFor } from '@testing-library/react';
import type { MailAlertTopic } from '@/entities/mail-alert/model';
import { useMailAlertTopicSwitch } from '@/features/mail-alert/hooks/useMailAlertTopicSwitch';
import { createQueryWrapper } from './support';

const TOPIC: MailAlertTopic = { kind: 'signal', signalType: 'golden_cross' };
const LINK = { s: 'sub-1', sig: 'abc' };

function setup(link?: typeof LINK) {
    const onChange = vi.fn();
    const onSubscriberRemoved = vi.fn();
    const hook = renderHook(
        () =>
            useMailAlertTopicSwitch({
                topic: TOPIC,
                link,
                onChange,
                onSubscriberRemoved,
            }),
        { wrapper: createQueryWrapper() }
    );
    return { ...hook, onChange, onSubscriberRemoved };
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe('useMailAlertTopicSwitch', () => {
    it('끄면 스위치를 먼저 움직이고 저장한 뒤 "껐어요"를 알린다', async () => {
        request.mockResolvedValue({ kind: 'saved' });
        const { result, onChange, onSubscriberRemoved } = setup();

        act(() => result.current.toggle(false));

        expect(onChange).toHaveBeenCalledWith(false, false);
        await waitFor(() =>
            expect(showToast).toHaveBeenCalledWith({
                message: '알림을 껐어요',
            })
        );
        expect(request).toHaveBeenCalledWith(TOPIC, false, undefined);
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onSubscriberRemoved).not.toHaveBeenCalled();
    });

    it('마지막 것을 꺼 구독자 행이 지워지면(stopped) 알린 뒤 onSubscriberRemoved를 부른다', async () => {
        request.mockResolvedValue({ kind: 'stopped' });
        const { result, onSubscriberRemoved } = setup();

        act(() => result.current.toggle(false));

        await waitFor(() => expect(onSubscriberRemoved).toHaveBeenCalledOnce());
        expect(showToast).toHaveBeenCalledWith({ message: '알림을 껐어요' });
    });

    it('거절되면(failed) 스위치를 되돌리고 그 이유를 알린다', async () => {
        request.mockResolvedValue({ kind: 'failed', status: 'unavailable' });
        const { result, onChange } = setup();

        act(() => result.current.toggle(true));

        await waitFor(() =>
            expect(onChange).toHaveBeenLastCalledWith(false, true)
        );
        expect(onChange.mock.calls).toEqual([
            [true, false],
            [false, true],
        ]);
        expect(showToast).toHaveBeenCalledWith({
            message: expect.stringMatching(/지금은 신청할 수 없어요/),
        });
    });

    it('요청이 던지면 되돌리고 일반 실패 문구를 알린다', async () => {
        request.mockRejectedValue(new Error('network'));
        const { result, onChange } = setup();

        act(() => result.current.toggle(false));

        await waitFor(() =>
            expect(onChange).toHaveBeenLastCalledWith(true, true)
        );
        expect(showToast).toHaveBeenCalledWith({
            message: expect.stringMatching(/지금은 신청할 수 없어요/),
        });
    });

    it('저장이 가는 동안은 진행 중이고, 다시 눌러도 요청이 겹치지 않는다', async () => {
        const pending = Promise.withResolvers<{ kind: 'saved' }>();
        request.mockReturnValue(pending.promise);
        const { result } = setup();

        act(() => result.current.toggle(false));
        await waitFor(() => expect(result.current.pending).toBe(true));
        act(() => result.current.toggle(true));

        expect(request).toHaveBeenCalledOnce();
        pending.resolve({ kind: 'saved' });
        await waitFor(() => expect(result.current.pending).toBe(false));
    });

    describe('메일 속 서명 링크로 열었을 때', () => {
        it('끄는 요청에는 링크 값을 싣는다', async () => {
            request.mockResolvedValue({ kind: 'saved' });
            const { result } = setup(LINK);

            act(() => result.current.toggle(false));

            await waitFor(() =>
                expect(request).toHaveBeenCalledWith(TOPIC, false, LINK)
            );
        });

        it('다시 켜려 하면 서버를 부르지 않고 스위치도 움직이지 않으며 이유를 알린다', () => {
            const { result, onChange } = setup(LINK);

            act(() => result.current.toggle(true));

            expect(request).not.toHaveBeenCalled();
            expect(onChange).not.toHaveBeenCalled();
            expect(showToast).toHaveBeenCalledExactlyOnceWith({
                message:
                    '메일 속 링크로는 끌 수만 있어요. 다시 켜려면 종목 화면에서 알림을 켜 주세요.',
            });
        });
    });
});
