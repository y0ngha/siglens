import { buildUsCloseSnapshot } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import { dataOnlyComposer } from '../marketWrapComposer';
import { toMarketWrapInput } from '../toMarketWrapInput';

describe('dataOnlyComposer', () => {
    it('서술을 쓰지 않고 표만 내는 결과를 돌려준다', async () => {
        const result = await dataOnlyComposer(
            toMarketWrapInput(buildUsCloseSnapshot())
        );

        expect(result).toEqual({
            status: 'data_only',
            narrative: null,
            verification: { attempts: [] },
            model: null,
            promptVersion: null,
        });
    });
});
