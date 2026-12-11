const { handleLeasedCron } = vi.hoisted(() => ({
    handleLeasedCron: vi.fn(),
}));

vi.mock('@/app/api/cron/leasedCron', () => ({ handleLeasedCron }));
vi.mock('@/shared/config/marketArticle', () => ({
    isMarketReportKrEnabled: vi.fn(),
}));
vi.mock('@/app/api/cron/market-report-kr/createDeps', () => ({
    createKrMarketReportDeps: vi.fn(),
}));
vi.mock('@/app/api/cron/market-report-kr/runKrMarketReport', () => ({
    runKrMarketReport: vi.fn(),
}));

import { createKrMarketReportDeps } from '@/app/api/cron/market-report-kr/createDeps';
import { PATCH } from '@/app/api/cron/market-report-kr/route';
import { runKrMarketReport } from '@/app/api/cron/market-report-kr/runKrMarketReport';
import { isMarketReportKrEnabled } from '@/shared/config/marketArticle';
import { MS_PER_MINUTE } from '@/shared/config/time';

const request = () =>
    new Request('https://siglens.io/api/cron/market-report-kr', {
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
        ([, options]) => options.name === 'market-report-kr'
    )?.[1];
}

describe('PATCH /api/cron/market-report-kr', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        handleLeasedCron.mockResolvedValue(new Response(null, { status: 202 }));
        vi.mocked(isMarketReportKrEnabled).mockReturnValue(true);
        vi.mocked(createKrMarketReportDeps).mockReturnValue({} as never);
        vi.mocked(runKrMarketReport).mockResolvedValue({ skipped: 'holiday' });
    });

    it('락 틀에 위임하고 틀의 응답을 그대로 돌려준다', async () => {
        const response = await PATCH(request());

        expect(response.status).toBe(202);
    });

    it('락 이름은 미국 글 크론과 다른 market-report-kr, TTL 15분, 데드라인 12분이다', async () => {
        await PATCH(request());

        const { name, leaseTtlSeconds, deadlineMs } = capturedOptions();
        expect({ name, leaseTtlSeconds, deadlineMs }).toEqual({
            name: 'market-report-kr',
            leaseTtlSeconds: 900,
            deadlineMs: 12 * MS_PER_MINUTE,
        });
    });

    it('켜져 있으면 의존성을 엮어 한 tick을 돌린다', async () => {
        await PATCH(request());
        const isDeadlineReached = () => false;

        const result = await capturedOptions().run({ isDeadlineReached });

        expect(result).toEqual({ skipped: 'holiday' });
        expect(runKrMarketReport).toHaveBeenCalledWith(expect.anything(), {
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

    it('스위치가 꺼져 있으면(기본) 아무것도 부르지 않고 disabled로 끝난다', async () => {
        vi.mocked(isMarketReportKrEnabled).mockReturnValue(false);
        await PATCH(request());

        const result = await capturedOptions().run({
            isDeadlineReached: () => false,
        });

        expect({
            result,
            deps: vi.mocked(createKrMarketReportDeps).mock.calls.length,
            runs: vi.mocked(runKrMarketReport).mock.calls.length,
        }).toEqual({ result: { skipped: 'disabled' }, deps: 0, runs: 0 });
    });
});
