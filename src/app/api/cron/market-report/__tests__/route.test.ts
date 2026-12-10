const { handleLeasedCron } = vi.hoisted(() => ({
    handleLeasedCron: vi.fn(),
}));

vi.mock('@/app/api/cron/leasedCron', () => ({ handleLeasedCron }));
vi.mock('@/shared/config/marketArticle', () => ({
    isMarketReportEnabled: vi.fn(),
}));
vi.mock('@/app/api/cron/market-report/createDeps', () => ({
    createMarketReportDeps: vi.fn(),
}));
vi.mock('@/app/api/cron/market-report/runMarketReport', () => ({
    runMarketReport: vi.fn(),
}));

import { createMarketReportDeps } from '@/app/api/cron/market-report/createDeps';
import { PATCH } from '@/app/api/cron/market-report/route';
import { runMarketReport } from '@/app/api/cron/market-report/runMarketReport';
import { isMarketReportEnabled } from '@/shared/config/marketArticle';
import { MS_PER_MINUTE } from '@/shared/config/time';

const request = () =>
    new Request('https://siglens.io/api/cron/market-report', {
        method: 'PATCH',
    });

interface CapturedOptions {
    name: string;
    leaseTtlSeconds: number;
    deadlineMs: number;
    run: (context: { isDeadlineReached: () => boolean }) => Promise<unknown>;
}

function capturedOptions(): CapturedOptions {
    return handleLeasedCron.mock.calls.find(
        ([, options]) => options.name === 'market-report'
    )?.[1];
}

describe('PATCH /api/cron/market-report', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        handleLeasedCron.mockResolvedValue(new Response(null, { status: 202 }));
        vi.mocked(isMarketReportEnabled).mockReturnValue(true);
        vi.mocked(createMarketReportDeps).mockReturnValue({} as never);
        vi.mocked(runMarketReport).mockResolvedValue({ skipped: 'holiday' });
    });

    it('락 틀에 위임하고 틀의 응답을 그대로 돌려준다', async () => {
        const response = await PATCH(request());

        expect(response.status).toBe(202);
        expect(handleLeasedCron).toHaveBeenCalledWith(
            expect.any(Request),
            expect.any(Object)
        );
    });

    it('이름은 market-report, 락 TTL 15분, 데드라인 12분이다', async () => {
        await PATCH(request());

        const { name, leaseTtlSeconds, deadlineMs } = capturedOptions();
        expect({ name, leaseTtlSeconds, deadlineMs }).toEqual({
            name: 'market-report',
            leaseTtlSeconds: 900,
            deadlineMs: 12 * MS_PER_MINUTE,
        });
    });

    it('켜져 있으면 의존성을 엮어 한 tick을 돌린다', async () => {
        await PATCH(request());
        const isDeadlineReached = () => false;

        const result = await capturedOptions().run({ isDeadlineReached });

        expect(result).toEqual({ skipped: 'holiday' });
        expect(runMarketReport).toHaveBeenCalledWith(expect.anything(), {
            now: expect.any(Date),
            isDeadlineReached,
            deadlineSignal: expect.any(AbortSignal),
        });
    });

    it('작성기에 넘기는 신호는 데드라인(12분) 뒤에 끊기게 만든다', async () => {
        const timeout = vi.spyOn(AbortSignal, 'timeout');
        try {
            await PATCH(request());
            await capturedOptions().run({ isDeadlineReached: () => false });

            expect(timeout).toHaveBeenCalledWith(12 * MS_PER_MINUTE);
        } finally {
            timeout.mockRestore();
        }
    });

    it('킬 스위치가 꺼져 있으면 아무것도 부르지 않고 disabled로 끝난다', async () => {
        vi.mocked(isMarketReportEnabled).mockReturnValue(false);
        await PATCH(request());

        const result = await capturedOptions().run({
            isDeadlineReached: () => false,
        });

        expect({
            result,
            deps: vi.mocked(createMarketReportDeps).mock.calls.length,
            runs: vi.mocked(runMarketReport).mock.calls.length,
        }).toEqual({ result: { skipped: 'disabled' }, deps: 0, runs: 0 });
    });
});
