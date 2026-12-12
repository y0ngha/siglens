import { QueryClient } from '@tanstack/react-query';
import { forgetGuestAlert } from '../forgetGuestAlert';
import { getGuestAlertKnown, setGuestAlertKnown } from '../guestAlertIdentity';

describe('forgetGuestAlert', () => {
    it('이 탭의 비회원 표시를 지우고 그 패널 상태를 처음(new)으로 돌린다', () => {
        const client = new QueryClient();
        const key = ['state', 'AAPL'];
        client.setQueryData(key, { status: 'ready', owner: 'guest' });
        setGuestAlertKnown(true);

        forgetGuestAlert(client, key);

        expect(getGuestAlertKnown()).toBe(false);
        expect(client.getQueryData(key)).toEqual({
            status: 'new',
            accountEmail: null,
        });
    });
});
