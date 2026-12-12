const request = vi.hoisted(() => vi.fn());
vi.mock('@/features/mail-alert/lib/alertTopicSwitchRequest', () => ({
    requestSymbolAlertOption: request,
}));

import { act, renderHook, waitFor } from '@testing-library/react';
import { useSymbolAlertOption } from '@/features/mail-alert/hooks/useSymbolAlertOption';
import { createQueryWrapper } from './support';

function setup() {
    const onChange = vi.fn();
    const hook = renderHook(
        () =>
            useSymbolAlertOption({
                target: { symbol: 'AAPL' },
                part: 'signals',
                value: 'trend',
                onChange,
                onNotice: vi.fn(),
                onSubscriberRemoved: vi.fn(),
            }),
        { wrapper: createQueryWrapper() }
    );
    return { ...hook, onChange };
}

describe('useSymbolAlertOption', () => {
    it('저장이 진행 중이면 같은 값을 다시 눌러도 요청이 겹치지 않는다', async () => {
        request.mockReturnValue(new Promise(() => {}));
        const { result, onChange } = setup();

        await act(async () => result.current.toggle(true));
        await waitFor(() => expect(result.current.pending).toBe(true));
        await act(async () => result.current.toggle(false));

        expect(request).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledTimes(1);
    });
});
