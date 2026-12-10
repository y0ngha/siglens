import { describe, expect, it } from 'vitest';
import { STATUS_CLASS } from '../../utils/holderStatus';

describe('holderStatus', () => {
    it('들어온 쪽(신규·증가)은 성공, 나간 쪽(감소·청산)은 위험 톤을 쓴다', () => {
        expect(STATUS_CLASS.new).toBe(STATUS_CLASS.increased);
        expect(STATUS_CLASS.new).toContain('text-ui-success-text');
        expect(STATUS_CLASS.decreased).toBe(STATUS_CLASS.exited);
        expect(STATUS_CLASS.exited).toContain('text-ui-danger-text');
        expect(STATUS_CLASS.unchanged).toContain('text-secondary-300');
    });
});
