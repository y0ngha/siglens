vi.mock('server-only', () => ({}));
vi.mock('@/shared/config/dashboardScope', async importOriginal => {
    const actual =
        await importOriginal<typeof import('@/shared/config/dashboardScope')>();
    return {
        ...actual,
        KR_DASHBOARD_SCOPE: {
            ...actual.KR_DASHBOARD_SCOPE,
            indices: actual.KR_DASHBOARD_SCOPE.indices.filter(
                index => index.symbol !== 'USDKRW'
            ),
        },
    };
});

describe('createDeps: 한국 대시보드 범위', () => {
    it('환율 지수(USDKRW)가 범위에 없으면 로드 시점에 던진다', async () => {
        await expect(import('../createDeps')).rejects.toThrow(
            '[market-report-kr] USDKRW missing from KR scope'
        );
    });
});
