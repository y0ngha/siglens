vi.mock('@/shared/api/market/sessionSpecFor', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/api/market/sessionSpecFor')
    >()),
    KR_EQUITY_SESSION: { kind: 'continuous' },
}));

describe('krTradingDays: 한국 세션 명세', () => {
    it('한국 세션이 휴장일이 있는 형태가 아니면 로드 시점에 던진다', async () => {
        await expect(import('../krTradingDays')).rejects.toThrow(
            '[market-report-kr] KR_EQUITY_SESSION must be scheduled'
        );
    });
});
