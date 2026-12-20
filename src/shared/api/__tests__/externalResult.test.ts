import { describe, expect, it } from 'vitest';
import {
    describeExternalFailure,
    externalFail,
} from '@/shared/api/externalResult';

describe('externalFail', () => {
    it('상태 코드를 주면 실패에 싣는다', () => {
        expect(externalFail('http', 429)).toEqual({
            ok: false,
            reason: 'http',
            status: 429,
        });
    });

    it('상태 코드가 없으면 키를 만들지 않는다', () => {
        expect(externalFail('timeout')).not.toHaveProperty('status');
    });
});

describe('describeExternalFailure', () => {
    it('상태 코드가 있으면 사유 뒤에 붙인다', () => {
        expect(describeExternalFailure({ reason: 'http', status: 403 })).toBe(
            'http:403'
        );
    });

    it('상태 코드가 없으면 사유만 쓴다', () => {
        expect(describeExternalFailure({ reason: 'timeout' })).toBe('timeout');
    });
});
