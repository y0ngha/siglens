import { describe, expect, it } from 'vitest';
import { parseRangeLabel } from '@/entities/market-expectations/lib/parseRangeLabel';

describe('parseRangeLabel', () => {
    // 모두 로컬 Redis에 저장된 비트코인 연말 사다리의 실제 이름이다.
    it.each([
        ['20,000 to 24,999.99', { lower: 20000, upper: 25000 }],
        ['30,000 to 34,999.99', { lower: 30000, upper: 35000 }],
        ['100,000 to 104,999.99', { lower: 100000, upper: 105000 }],
        ['19,999.99 or below', { lower: null, upper: 20000 }],
        ['150,000 or above', { lower: 150000, upper: null }],
    ])('"%s"를 경계로 읽는다', (label, expected) => {
        expect(parseRangeLabel(label)).toEqual(expected);
    });

    it('위쪽 끝이 .99가 아니면 그대로 둔다', () => {
        expect(parseRangeLabel('1,000 to 1,500.5')).toEqual({
            lower: 1000,
            upper: 1500.5,
        });
    });

    it('100 미만 값의 .99는 올리지 않는다', () => {
        expect(parseRangeLabel('0 to 0.99')).toEqual({ lower: 0, upper: 0.99 });
        expect(parseRangeLabel('0.99 or below')).toEqual({
            lower: null,
            upper: 0.99,
        });
    });

    it('앞뒤 공백은 무시한다', () => {
        expect(parseRangeLabel('  30,000 to 34,999.99 ')?.lower).toBe(30000);
    });

    it.each([
        'Hike 25bps',
        'Hike >25bps',
        'Fed maintains rate',
        '50+ bps decrease',
        'No change',
        'Yes',
        '',
        '30,000 to',
        'to 34,999.99',
        '30,000 - 34,999.99',
    ])('알려진 모양이 아닌 "%s"는 null이다', label => {
        expect(parseRangeLabel(label)).toBeNull();
    });
});
