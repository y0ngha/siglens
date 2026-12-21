const mocks = vi.hoisted(() => ({
    list: vi.fn(),
    deps: vi.fn(),
    launched: vi.fn(() => true),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/entities/mail-alert/server/createChartPriceAlertFlow', () => ({
    listChartPriceAlertOptions: mocks.list,
}));
vi.mock('../server/chartPriceAlertDeps', () => ({
    chartPriceAlertDeps: mocks.deps,
}));
vi.mock(
    '@/entities/mail-alert/lib/priceAlertConstants',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/mail-alert/lib/priceAlertConstants')
        >()),
        isPriceAlertLaunched: mocks.launched,
    })
);

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listChartPriceAlertOptionsAction } from '../actions/listChartPriceAlertOptionsAction';

const OPTIONS = [{ kind: 'support', price: 171 }];

describe('listChartPriceAlertOptionsAction', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.launched.mockReturnValue(true);
        mocks.deps.mockResolvedValue({ marker: 'deps' });
        mocks.list.mockResolvedValue(OPTIONS);
    });

    it('대문자로 맞춘 종목으로 옵션을 읽어 돌려준다(옵션 전용 한도 키 사용)', async () => {
        expect(await listChartPriceAlertOptionsAction('aapl')).toEqual(OPTIONS);

        expect(mocks.deps).toHaveBeenCalledWith(
            'listChartPriceAlertOptionsAction',
            'price-alert:chart-options:ip:'
        );
        expect(mocks.list).toHaveBeenCalledWith({ marker: 'deps' }, 'AAPL');
    });

    it.each([
        ['문자열이 아님', 123],
        ['너무 긺', 'A'.repeat(17)],
        ['형식이 틀림', 'A B!'],
        ['빈 문자열', ''],
    ])('입력 검증: %s이면 읽지 않고 빈 목록이다', async (_name, input) => {
        expect(await listChartPriceAlertOptionsAction(input)).toEqual([]);
        expect(mocks.list).not.toHaveBeenCalled();
    });

    it('기능이 꺼져 있으면 읽지 않는다', async () => {
        mocks.launched.mockReturnValue(false);

        expect(await listChartPriceAlertOptionsAction('AAPL')).toEqual([]);
        expect(mocks.list).not.toHaveBeenCalled();
    });

    it('읽다가 던져도 빈 목록이다(던지지 않는다)', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        mocks.list.mockRejectedValue(new Error('boom'));

        expect(await listChartPriceAlertOptionsAction('AAPL')).toEqual([]);
    });
});
