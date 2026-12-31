import { companyEarningsDates } from '../companyEarningsDates';

const DATES = ['2026-07-30'];

describe('companyEarningsDates', () => {
    it('주식이거나 종류를 모르면 그대로 넘긴다', () => {
        expect(companyEarningsDates({ kind: 'stock' }, DATES)).toBe(DATES);
        expect(companyEarningsDates(undefined, DATES)).toBe(DATES);
    });

    it.each(['etf', 'leveraged_etf', 'inverse_etf', 'etn', 'crypto'] as const)(
        '%s에는 넘기지 않는다',
        kind => {
            expect(companyEarningsDates({ kind }, DATES)).toBeUndefined();
        }
    );
});
