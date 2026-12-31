import { calculateTool } from '@/features/agent-tools/server/tools/calculate';
import { makeToolRuntime, toolContext } from './fixtures/toolRuntime';

describe('calculateTool', () => {
    it('계산기의 결과를 그대로 돌려준다', async () => {
        await expect(
            calculateTool(
                { kind: 'pct_change', from: 100, to: 75 },
                toolContext(),
                makeToolRuntime()
            )
        ).resolves.toMatchObject({
            kind: 'pct_change',
            result: { changePct: -25, breakevenRisePct: 33.33 },
        });
    });

    it('인자 오류는 던지지 않고 고칠 인자를 알린다', async () => {
        await expect(
            calculateTool(
                { kind: 'pct_change', from: 100 },
                toolContext(),
                makeToolRuntime()
            )
        ).resolves.toEqual({
            error: 'invalid_args',
            argument: 'to',
            reason: 'to is required for kind pct_change',
        });
    });
});
