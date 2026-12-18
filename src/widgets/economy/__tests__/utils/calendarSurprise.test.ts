import {
    calendarSentimentLabel,
    calendarSurprise,
    surpriseLabel,
} from '@/widgets/economy/utils/calendarSurprise';

describe('calendarSurprise', () => {
    it('실제값이 예상보다 크면 상회, 작으면 하회다', () => {
        expect(calendarSurprise(0.3, 0.28)).toBe('above');
        expect(calendarSurprise(4.1, 4.2)).toBe('below');
        expect(calendarSurprise(-120, -100)).toBe('below');
    });

    it('같으면 부합이고, 부동소수 오차는 같은 값으로 본다', () => {
        expect(calendarSurprise(0.3, 0.3)).toBe('inline');
        expect(calendarSurprise(0.1 + 0.2, 0.3)).toBe('inline');
    });

    it('실제값이나 예상값이 없으면 판정하지 않는다', () => {
        expect(calendarSurprise(null, 0.3)).toBeNull();
        expect(calendarSurprise(0.3, null)).toBeNull();
        expect(calendarSurprise(Number.NaN, 0.3)).toBeNull();
    });
});

describe('surpriseLabel', () => {
    const t = (key: string) => key.split('.')[1];

    it('방향마다 자기 키를 부른다', () => {
        expect(surpriseLabel('above', t)).toBe('surpriseAbove');
        expect(surpriseLabel('below', t)).toBe('surpriseBelow');
        expect(surpriseLabel('inline', t)).toBe('surpriseInline');
    });
});

describe('calendarSentimentLabel', () => {
    const t = (key: string) => key.split('.')[1];

    it('시장 영향마다 자기 키를 부른다', () => {
        expect(calendarSentimentLabel('bullish', t)).toBe('sentimentBullish');
        expect(calendarSentimentLabel('neutral', t)).toBe('sentimentNeutral');
        expect(calendarSentimentLabel('bearish', t)).toBe('sentimentBearish');
    });
});
