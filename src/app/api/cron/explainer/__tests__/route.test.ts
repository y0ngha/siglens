const { handleLeasedCron } = vi.hoisted(() => ({
    handleLeasedCron: vi.fn(),
}));

vi.mock('@/app/api/cron/leasedCron', () => ({ handleLeasedCron }));
vi.mock('@/shared/api/explainerEnabled', () => ({
    isExplainerEnabled: vi.fn(),
}));
vi.mock('@/app/api/cron/explainer/createDeps', () => ({
    createExplainerDeps: vi.fn(),
}));
vi.mock('@/app/api/cron/explainer/runExplainer', () => ({
    runExplainer: vi.fn(),
}));

import { createExplainerDeps } from '@/app/api/cron/explainer/createDeps';
import { PATCH } from '@/app/api/cron/explainer/route';
import { runExplainer } from '@/app/api/cron/explainer/runExplainer';
import { isExplainerEnabled } from '@/shared/api/explainerEnabled';
import { MS_PER_MINUTE } from '@/shared/config/time';

const request = () =>
    new Request('https://siglens.io/api/cron/explainer', { method: 'PATCH' });

interface CapturedOptions {
    name: string;
    leaseTtlSeconds: number;
    deadlineMs: number;
    run: (context: { isDeadlineReached: () => boolean }) => Promise<unknown>;
}

function capturedOptions(): CapturedOptions {
    return handleLeasedCron.mock.calls.find(
        ([, options]) => options.name === 'explainer'
    )?.[1];
}

describe('PATCH /api/cron/explainer', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        handleLeasedCron.mockResolvedValue(new Response(null, { status: 202 }));
        vi.mocked(isExplainerEnabled).mockReturnValue(true);
        vi.mocked(createExplainerDeps).mockReturnValue({} as never);
        vi.mocked(runExplainer).mockResolvedValue({
            status: 'skipped',
            reason: 'weekly_limit',
        });
    });

    it('락 틀(인증·락·202)에 위임하고 틀의 응답을 그대로 돌려준다', async () => {
        const response = await PATCH(request());

        expect(response.status).toBe(202);
        expect(handleLeasedCron).toHaveBeenCalledWith(
            expect.any(Request),
            expect.any(Object)
        );
    });

    it('이름은 explainer, 락 TTL 20분, 데드라인 15분이고 TTL이 데드라인보다 길다', async () => {
        await PATCH(request());

        const { name, leaseTtlSeconds, deadlineMs } = capturedOptions();
        expect({ name, leaseTtlSeconds, deadlineMs }).toEqual({
            name: 'explainer',
            leaseTtlSeconds: 1200,
            deadlineMs: 15 * MS_PER_MINUTE,
        });
        expect(leaseTtlSeconds * 1000).toBeGreaterThan(deadlineMs);
    });

    it('켜져 있으면 의존성을 엮어 한 번 돌린다', async () => {
        await PATCH(request());
        const isDeadlineReached = () => false;

        const result = await capturedOptions().run({ isDeadlineReached });

        expect(result).toEqual({ status: 'skipped', reason: 'weekly_limit' });
        expect(runExplainer).toHaveBeenCalledWith(expect.anything(), {
            now: expect.any(Date),
            isDeadlineReached,
            deadlineSignal: expect.any(AbortSignal),
        });
    });

    it('모델 호출에 넘기는 신호는 데드라인(15분) 뒤에 끊기게 만든다', async () => {
        const timeout = vi.spyOn(AbortSignal, 'timeout');
        try {
            await PATCH(request());
            await capturedOptions().run({ isDeadlineReached: () => false });

            expect(timeout).toHaveBeenCalledWith(15 * MS_PER_MINUTE);
        } finally {
            timeout.mockRestore();
        }
    });

    it('스위치가 꺼져 있으면(기본) 의존성도 만들지 않고 disabled로 끝난다', async () => {
        vi.mocked(isExplainerEnabled).mockReturnValue(false);
        await PATCH(request());

        const result = await capturedOptions().run({
            isDeadlineReached: () => false,
        });

        expect({
            result,
            deps: vi.mocked(createExplainerDeps).mock.calls.length,
            runs: vi.mocked(runExplainer).mock.calls.length,
        }).toEqual({ result: { skipped: 'disabled' }, deps: 0, runs: 0 });
    });
});
