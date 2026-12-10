import { describe, expect, it } from 'vitest';
import {
    isRecordableSubject,
    matchCalendarEvent,
    parseCalendarInstant,
    subjectPrefix,
    type AnnouncedCalendarEvent,
} from '@/entities/market-expectations/lib/calendarEventMatch';

const event = (
    dateEt: string,
    name: string,
    actual = 0.3
): AnnouncedCalendarEvent => ({ dateEt, event: name, actual, unit: '%' });

const RESOLVES = new Date('2026-12-15T13:30:00Z');

describe('subjectPrefix / isRecordableSubject', () => {
    it('접두사는 첫 콜론 앞이다', () => {
        expect(subjectPrefix('core-cpi-yoy:2026-11')).toBe('core-cpi-yoy');
    });

    it.each(['cpi:2026-11', 'payrolls:2026-11', 'gdp:2026-12-23'])(
        '%s는 기록 대상이다',
        subject => {
            expect(isRecordableSubject(subject)).toBe(true);
        }
    );

    it.each(['fomc:2027-01-27', 'spx-week:2026-12-18', 'zq:2027-01'])(
        '%s는 기록 대상이 아니다',
        subject => {
            expect(isRecordableSubject(subject)).toBe(false);
        }
    );
});

describe('parseCalendarInstant', () => {
    it('존 표시 없는 FMP 일시를 UTC로 읽는다', () => {
        expect(parseCalendarInstant('2026-12-15 13:30:00')?.toISOString()).toBe(
            '2026-12-15T13:30:00.000Z'
        );
    });

    it('깨진 값은 null이다', () => {
        expect(parseCalendarInstant('soon')).toBeNull();
    });
});

describe('matchCalendarEvent', () => {
    it('이름이 맞는 발표를 찾는다', () => {
        const matched = matchCalendarEvent('cpi:2026-11', RESOLVES, [
            event('2026-12-15 13:30:00', 'Inflation Rate MoM (Nov)'),
        ]);

        expect(matched?.at.toISOString()).toBe('2026-12-15T13:30:00.000Z');
    });

    it('월간 CPI는 근원 CPI나 전년비와 섞이지 않는다', () => {
        const matched = matchCalendarEvent('cpi:2026-11', RESOLVES, [
            event('2026-12-15 13:30:00', 'Core Inflation Rate MoM (Nov)'),
            event('2026-12-15 13:30:00', 'Inflation Rate YoY (Nov)'),
        ]);

        expect(matched).toBeNull();
    });

    it('기준월이 붙은 이름도 맞춘다', () => {
        const matched = matchCalendarEvent('unemployment:2026-11', RESOLVES, [
            event('2026-12-15 13:30:00', 'Unemployment Rate (Nov)', 4.2),
        ]);

        expect(matched?.event.actual).toBe(4.2);
    });

    it('정산 시각에서 이틀을 넘게 벗어난 발표는 다른 달 것이다', () => {
        const matched = matchCalendarEvent('cpi:2026-11', RESOLVES, [
            event('2026-11-13 13:30:00', 'Inflation Rate MoM (Nov)'),
        ]);

        expect(matched).toBeNull();
    });

    it('이름이 같은 발표가 둘이면 정산 시각에 더 가까운 쪽이다', () => {
        const matched = matchCalendarEvent('cpi:2026-11', RESOLVES, [
            event('2026-12-17 13:30:00', 'Inflation Rate MoM (Nov)', 0.1),
            event('2026-12-15 13:30:00', 'Inflation Rate MoM (Nov)', 0.3),
        ]);

        expect(matched?.event.actual).toBe(0.3);
    });

    it('추적하지 않는 접두사는 null이다', () => {
        expect(
            matchCalendarEvent('fomc:2027-01-27', RESOLVES, [
                event('2026-12-15 13:30:00', 'Fed Interest Rate Decision'),
            ])
        ).toBeNull();
    });
});

/** 2026-12-10 FMP stable 경제 캘린더(US)에서 본 실제 이름. */
describe('matchCalendarEvent (FMP 실제 이름)', () => {
    const matches = (subject: string, name: string): boolean =>
        matchCalendarEvent(subject, RESOLVES, [
            event('2026-12-15 13:30:00', name),
        ]) !== null;

    it.each([
        ['cpi:2026-11', 'Inflation Rate MoM (Nov)'],
        ['cpi-yoy:2026-11', 'Inflation Rate YoY (Nov)'],
        ['core-cpi-yoy:2026-11', 'Core Inflation Rate YoY (Nov)'],
        ['payrolls:2026-11', 'Non Farm Payrolls (Nov)'],
        ['unemployment:2026-11', 'Unemployment Rate (Nov)'],
        ['gdp:2026-12-23', 'GDP Growth Rate QoQ (Q3)'],
        ['gdp:2026-12-23', 'GDP Growth Rate QoQ Adv (Q3)'],
        ['gdp:2026-12-23', 'GDP Growth Rate QoQ 2nd (Q3)'],
        ['gdp:2026-12-23', 'GDP Growth Rate QoQ Final (Q3)'],
    ])('%s는 "%s"와 맞는다', (subject, name) => {
        expect(matches(subject, name)).toBe(true);
    });

    it.each([
        ['payrolls:2026-11', 'Nonfarm Payrolls Private (Nov)'],
        ['payrolls:2026-11', 'Government Payrolls (Nov)'],
        ['payrolls:2026-11', 'Manufacturing Payrolls (Nov)'],
        ['unemployment:2026-11', 'U-6 Unemployment Rate (Nov)'],
        ['gdp:2026-12-23', 'GDP Price Index QoQ (Q3)'],
        ['gdp:2026-12-23', 'GDP Sales QoQ (Q3)'],
        ['gdp:2026-12-23', 'Atlanta Fed GDPNow (Q4)'],
        ['cpi:2026-11', 'CPI (Nov)'],
        ['cpi:2026-11', 'Core CPI (Nov)'],
        ['cpi:2026-11', 'Core Inflation Rate MoM (Nov)'],
        ['cpi:2026-11', 'Inflation Rate YoY (Nov)'],
        ['cpi-yoy:2026-11', 'Core Inflation Rate YoY (Nov)'],
        ['core-cpi-yoy:2026-11', 'Inflation Rate YoY (Nov)'],
        ['cpi:2026-11', 'Inflation Rate MoM'],
    ])('%s는 "%s"와 맞지 않는다', (subject, name) => {
        expect(matches(subject, name)).toBe(false);
    });
});
