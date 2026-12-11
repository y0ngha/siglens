import { describe, it, expect } from 'vitest';
import {
    normalizeIndicatorName,
    koreanizePeriodToken,
    indicatorLabelKoFromMaps,
    koreanizeFedSpeakerEvent,
} from '@/entities/economy/lib/indicatorNameKo';

describe('normalizeIndicatorName', () => {
    it('splits a trailing month parenthetical into base + period', () => {
        expect(
            normalizeIndicatorName('Core PCE Price Index YoY (May)')
        ).toEqual({ base: 'Core PCE Price Index YoY', period: 'May' });
    });

    it('splits a trailing quarter parenthetical', () => {
        expect(normalizeIndicatorName('GDP Growth Rate QoQ (Q1)')).toEqual({
            base: 'GDP Growth Rate QoQ',
            period: 'Q1',
        });
    });

    it('splits a slash date-token parenthetical', () => {
        expect(
            normalizeIndicatorName('Fed Interest Rate Decision (Jun/20)')
        ).toEqual({ base: 'Fed Interest Rate Decision', period: 'Jun/20' });
    });

    it('returns an empty period when there is no parenthetical', () => {
        expect(normalizeIndicatorName('Initial Jobless Claims')).toEqual({
            base: 'Initial Jobless Claims',
            period: '',
        });
    });

    it('strips only the final parenthetical, preserving interior ones', () => {
        expect(normalizeIndicatorName('Index (ex Food) MoM (Apr)')).toEqual({
            base: 'Index (ex Food) MoM',
            period: 'Apr',
        });
    });

    it('trims surrounding whitespace from base', () => {
        expect(normalizeIndicatorName('  CPI YoY (Apr)  ')).toEqual({
            base: 'CPI YoY',
            period: 'Apr',
        });
    });
});

describe('koreanizePeriodToken', () => {
    it('translates change-direction tokens', () => {
        expect(koreanizePeriodToken('YoY')).toBe('전년比');
        expect(koreanizePeriodToken('MoM')).toBe('전월比');
        expect(koreanizePeriodToken('QoQ')).toBe('전분기比');
    });

    it('translates month abbreviations', () => {
        expect(koreanizePeriodToken('May')).toBe('5월');
        expect(koreanizePeriodToken('Jan')).toBe('1월');
        expect(koreanizePeriodToken('Dec')).toBe('12월');
    });

    it('translates quarter tokens', () => {
        expect(koreanizePeriodToken('Q1')).toBe('1분기');
        expect(koreanizePeriodToken('Q4')).toBe('4분기');
    });

    it('returns an unknown token unchanged', () => {
        expect(koreanizePeriodToken('Jun/20')).toBe('Jun/20');
        expect(koreanizePeriodToken('')).toBe('');
    });
});

describe('indicatorLabelKoFromMaps', () => {
    it('renders dict base + Korean period when the base is mapped', () => {
        expect(
            indicatorLabelKoFromMaps('Core PCE Price Index YoY (May)', {}, 'ko')
        ).toBe('근원 PCE 물가지수(전년比) (5월)');
    });

    it('renders a mapped base with no period parenthetical', () => {
        expect(indicatorLabelKoFromMaps('Nonfarm Payrolls', {}, 'ko')).toBe(
            '비농업 고용'
        );
    });

    it('falls back to the DB-cache map when dict misses', () => {
        expect(
            indicatorLabelKoFromMaps(
                'Some Obscure Index YoY (May)',
                {
                    'Some Obscure Index YoY': '어떤 모호한 지수(전년比)',
                },
                'ko'
            )
        ).toBe('어떤 모호한 지수(전년比) (5월)');
    });

    it('falls back to the raw English name when both maps miss', () => {
        expect(
            indicatorLabelKoFromMaps('Totally Unknown Thing (Apr)', {}, 'ko')
        ).toBe('Totally Unknown Thing (Apr)');
    });
});

/**
 * 한국어 페이지에 영문 이벤트명이 섞여 있었다 — 같은 패널에서
 * "수출물가지수 전년比" 옆에 "50-Year KTB Auction"이 나란히 놓였고,
 * 프로덕션에서도 같았다. 사전에 없으면 원문을 그대로 내보내는 설계라
 * 조용히 영문으로 남는다.
 */
describe('한국 캘린더 이벤트명', () => {
    it.each([
        ['50-Year KTB Auction (Aug)', '국고채 50년 입찰'],
        ['10-Year KTB Auction', '국고채 10년 입찰'],
        ['Consumer Confidence (Aug)', '소비자심리지수'],
        ['Business Confidence', '기업경기실사지수'],
        ['M3 Money Supply (Jun)', 'M3 통화량'],
    ])('%s → 한국어', (raw, expected) => {
        expect(indicatorLabelKoFromMaps(raw, {}, 'ko')).toContain(expected);
    });

    it('사전에 없는 이름은 원문을 유지한다 — 임의 번역을 지어내지 않는다', () => {
        expect(
            indicatorLabelKoFromMaps('Totally Unknown Series', {}, 'ko')
        ).toBe('Totally Unknown Series');
    });
});

describe('Fed speaker events', () => {
    it('composes the speaker name from the table, ignoring a bad cached row', () => {
        expect(
            indicatorLabelKoFromMaps(
                'Fed Goolsbee Speech',
                { 'Fed Goolsbee Speech': '연준 구즈베리 연설' },
                'ko'
            )
        ).toBe('연준 굴스비 연설');
    });

    it('handles role titles and the Speaks variant', () => {
        expect(koreanizeFedSpeakerEvent('Fed Chair Powell Speech')).toBe(
            '연준 의장 파월 연설'
        );
        expect(koreanizeFedSpeakerEvent('Fed Barr Speaks')).toBe(
            '연준 바 연설'
        );
        expect(koreanizeFedSpeakerEvent("Fed's Williams Remarks")).toBe(
            '연준 윌리엄스 발언'
        );
    });

    it('keeps the period suffix', () => {
        expect(
            indicatorLabelKoFromMaps('Fed Waller Speech (Dec/11)', {}, 'ko')
        ).toBe('연준 월러 연설 (Dec/11)');
    });

    it('returns null for unknown speakers and other events', () => {
        expect(koreanizeFedSpeakerEvent('Fed Nobody Speech')).toBeNull();
        expect(
            koreanizeFedSpeakerEvent('Fed Interest Rate Decision')
        ).toBeNull();
        expect(koreanizeFedSpeakerEvent('Fed Barrett Speech')).toBeNull();
    });

    it('does not translate for non-ko locales', () => {
        expect(indicatorLabelKoFromMaps('Fed Goolsbee Speech', {}, 'en')).toBe(
            'Fed Goolsbee Speech'
        );
    });
});
