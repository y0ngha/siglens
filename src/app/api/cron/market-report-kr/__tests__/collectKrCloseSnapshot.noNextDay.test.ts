vi.mock('../krTradingDays', async importOriginal => ({
    ...(await importOriginal<typeof import('../krTradingDays')>()),
    nextKrTradingDate: vi.fn(),
}));

import {
    collectKrCloseSnapshot,
    type KrCloseCollectDeps,
} from '../collectKrCloseSnapshot';
import { nextKrTradingDate } from '../krTradingDays';

describe('collectKrCloseSnapshot: 다음 거래일', () => {
    it('탐색 범위 안에 다음 거래일이 없으면 소스를 읽기 전에 던진다', async () => {
        vi.mocked(nextKrTradingDate).mockReturnValue(null);
        const ingestKrNews = vi.fn();
        // 다음 거래일 검사에서 던지므로 ingest 말고는 읽히지 않는다. 나머지 의존성은 일부러 비워 둔 부분 가짜다.
        const deps = { ingestKrNews } as unknown as KrCloseCollectDeps;

        await expect(
            collectKrCloseSnapshot(
                {
                    sessionDate: '2026-12-11',
                    closeAtMs: Date.parse('2026-12-11T06:30:00Z'),
                    now: new Date('2026-12-11T06:55:00Z'),
                },
                deps
            )
        ).rejects.toThrow(
            '[market-report-kr] no next trading day within range'
        );
        expect(ingestKrNews).not.toHaveBeenCalled();
    });
});
