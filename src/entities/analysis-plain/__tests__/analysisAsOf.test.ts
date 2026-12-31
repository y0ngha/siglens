import { describe, expect, it } from 'vitest';
import {
    isAsOfFixedByAnalysis,
    parseInstant,
    readAnalyzedAt,
    readBarTime,
} from '../lib/analysisAsOf';

const BAR_TIME = 1_790_640_000;
const ANALYZED_AT = '2026-09-29T21:00:00.000Z';

describe('parseInstant', () => {
    it('ISO 문자열만 Date로 바꾸고 나머지는 null이다', () => {
        expect(parseInstant(ANALYZED_AT)).toEqual(new Date(ANALYZED_AT));
        expect(parseInstant('어제')).toBeNull();
        expect(parseInstant(BAR_TIME)).toBeNull();
    });
});

describe('readBarTime · readAnalyzedAt', () => {
    it('payload에 든 값을 그대로 돌려준다', () => {
        const analysis = {
            dataAsOf: { barTime: BAR_TIME },
            analyzedAt: ANALYZED_AT,
        };

        expect(readBarTime(analysis)).toBe(BAR_TIME);
        expect(readAnalyzedAt(analysis)).toBe(ANALYZED_AT);
    });

    it.each([null, 'text', {}, { dataAsOf: null }, { dataAsOf: 'x' }])(
        '필드가 없거나 모양이 다르면(%j) undefined다',
        analysis => {
            expect(readBarTime(analysis)).toBeUndefined();
            expect(readAnalyzedAt(analysis)).toBeUndefined();
        }
    );
});

describe('isAsOfFixedByAnalysis', () => {
    it('봉 시각과 분석 시각이 둘 다 있으면 참이다', () => {
        expect(
            isAsOfFixedByAnalysis({
                dataAsOf: { barTime: BAR_TIME },
                analyzedAt: ANALYZED_AT,
            })
        ).toBe(true);
    });

    it.each([
        ['봉 시각이 없다', { analyzedAt: ANALYZED_AT }],
        ['분석 시각이 없다', { dataAsOf: { barTime: BAR_TIME } }],
        [
            '봉 시각이 숫자가 아니다',
            { dataAsOf: { barTime: '0' }, analyzedAt: ANALYZED_AT },
        ],
        [
            '봉 시각이 날짜가 되지 않는다',
            { dataAsOf: { barTime: Infinity }, analyzedAt: ANALYZED_AT },
        ],
    ])('%s → 거짓', (_label, analysis) => {
        expect(isAsOfFixedByAnalysis(analysis)).toBe(false);
    });
});
