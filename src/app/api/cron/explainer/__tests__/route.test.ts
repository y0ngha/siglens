const { handleLeasedCron } = vi.hoisted(() => ({
    handleLeasedCron: vi.fn(),
}));

vi.mock('@/app/api/cron/leasedCron', () => ({ handleLeasedCron }));
vi.mock('@/shared/api/explainerEnabled', () => ({
    isExplainerEnabled: vi.fn(),
}));
vi.mock('@/app/api/cron/explainer/createDeps', () => ({
    createExplainerDeps: vi.fn(),
    createIssueExplainerDeps: vi.fn(),
}));
vi.mock('@/app/api/cron/explainer/runIssueExplainers', () => ({
    runIssueExplainers: vi.fn(),
}));
vi.mock('@/app/api/cron/explainer/runExplainer', () => ({
    runExplainer: vi.fn(),
}));

import {
    createExplainerDeps,
    createIssueExplainerDeps,
} from '@/app/api/cron/explainer/createDeps';
import { PATCH } from '@/app/api/cron/explainer/route';
import { runExplainer } from '@/app/api/cron/explainer/runExplainer';
import { runIssueExplainers } from '@/app/api/cron/explainer/runIssueExplainers';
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
        vi.mocked(createIssueExplainerDeps).mockReturnValue({} as never);
        vi.mocked(runExplainer).mockResolvedValue({
            status: 'skipped',
            reason: 'weekly_limit',
        });
        vi.mocked(runIssueExplainers).mockResolvedValue({
            status: 'skipped',
            reason: 'no_issue',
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

        expect(result).toEqual({
            term: { status: 'skipped', reason: 'weekly_limit' },
            issue: { status: 'skipped', reason: 'no_issue' },
        });
        expect(runExplainer).toHaveBeenCalledWith(expect.anything(), {
            now: expect.any(Date),
            isDeadlineReached,
            deadlineSignal: expect.any(AbortSignal),
        });
        expect(runIssueExplainers).toHaveBeenCalledWith(expect.anything(), {
            now: expect.any(Date),
            isDeadlineReached,
            deadlineSignal: expect.any(AbortSignal),
        });
    });

    it('한쪽이 던져도 다른 쪽은 돌고 결과에 오류로 적힌다', async () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.mocked(runExplainer).mockRejectedValue(new Error('boom'));
        await PATCH(request());

        const result = await capturedOptions().run({
            isDeadlineReached: () => false,
        });

        expect(result).toEqual({
            term: { error: 'failed' },
            issue: { status: 'skipped', reason: 'no_issue' },
        });
        expect(runIssueExplainers).toHaveBeenCalledTimes(1);
        spy.mockRestore();
    });

    it('용어 해설이 끝난 뒤에 이슈 해설을 시작한다(겹치지 않는다)', async () => {
        const order: string[] = [];
        vi.mocked(runExplainer).mockImplementation(async () => {
            order.push('term:start');
            await Promise.resolve();
            order.push('term:end');
            return { status: 'skipped', reason: 'weekly_limit' };
        });
        vi.mocked(runIssueExplainers).mockImplementation(async () => {
            order.push('issue:start');
            return { status: 'skipped', reason: 'no_issue' };
        });
        await PATCH(request());

        await capturedOptions().run({ isDeadlineReached: () => false });

        expect(order).toEqual(['term:start', 'term:end', 'issue:start']);
    });

    it('용어 해설 뒤 데드라인에 닿았으면 이슈 해설은 시작하지 않는다', async () => {
        await PATCH(request());

        const result = await capturedOptions().run({
            isDeadlineReached: () => true,
        });

        expect(result).toEqual({
            term: { status: 'skipped', reason: 'weekly_limit' },
            issue: { skipped: 'deadline' },
        });
        expect(runIssueExplainers).not.toHaveBeenCalled();
    });

    it('이슈 해설이 던져도 용어 해설 결과는 남는다', async () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.mocked(runIssueExplainers).mockRejectedValue(new Error('boom'));
        await PATCH(request());

        const result = await capturedOptions().run({
            isDeadlineReached: () => false,
        });

        expect(result).toEqual({
            term: { status: 'skipped', reason: 'weekly_limit' },
            issue: { error: 'failed' },
        });
        spy.mockRestore();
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
            runs:
                vi.mocked(runExplainer).mock.calls.length +
                vi.mocked(runIssueExplainers).mock.calls.length,
        }).toEqual({ result: { skipped: 'disabled' }, deps: 0, runs: 0 });
    });
});
