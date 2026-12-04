import {
    requestSymbolAlertPanel,
    subscribeSymbolAlertPanelRequests,
} from '@/features/mail-alert/lib/symbolAlertPanelRequests';

describe('symbolAlertPanelRequests', () => {
    it('요청한 종목을 구독자 모두에게 알린다', () => {
        const first = vi.fn();
        const second = vi.fn();
        const offFirst = subscribeSymbolAlertPanelRequests(first);
        const offSecond = subscribeSymbolAlertPanelRequests(second);

        requestSymbolAlertPanel('NFLX');

        expect(first).toHaveBeenCalledExactlyOnceWith('NFLX');
        expect(second).toHaveBeenCalledExactlyOnceWith('NFLX');
        offFirst();
        offSecond();
    });

    it('구독을 해제하면 그 구독자에게는 더 알리지 않고, 남은 구독자는 계속 받는다', () => {
        const gone = vi.fn();
        const stays = vi.fn();
        const offGone = subscribeSymbolAlertPanelRequests(gone);
        const offStays = subscribeSymbolAlertPanelRequests(stays);

        offGone();
        requestSymbolAlertPanel('AAPL');

        expect(gone).not.toHaveBeenCalled();
        expect(stays).toHaveBeenCalledExactlyOnceWith('AAPL');
        offStays();
    });

    it('구독자가 없으면 요청은 아무 일도 하지 않는다(던지지 않는다)', () => {
        expect(() => requestSymbolAlertPanel('AAPL')).not.toThrow();
    });
});
