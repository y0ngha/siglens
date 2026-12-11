import type { CalendarGridEvent } from '@/widgets/economy/model/calendarTypes';
import {
    buildValueParts,
    isRewrittenCalendarUnit,
} from '@/widgets/economy/utils/calendarValueParts';

const t = (key: string, values: { v0: string }) =>
    `${key.split('.')[1]}:${values.v0}`;

const ev = (patch: Partial<CalendarGridEvent>): CalendarGridEvent =>
    ({
        date: '2026-06-20 08:30:00',
        event: 'CPI',
        impact: 'High',
        actual: null,
        estimate: null,
        previous: null,
        unit: '',
        ...patch,
    }) as CalendarGridEvent;

describe('buildValueParts', () => {
    it('유한수인 조각만 예상·이전·실제 순으로 낸다', () => {
        expect(
            buildValueParts(
                ev({ estimate: 1, previous: 2, actual: 3 }),
                t,
                'en'
            )
        ).toEqual(['forecastPart:1', 'previousPart:2', 'actualPart:3']);
        expect(buildValueParts(ev({ previous: Number.NaN }), t, 'en')).toEqual(
            []
        );
    });

    it('기준값이 없는데 실제가 0이면 자리표시값으로 보고 뺀다', () => {
        expect(buildValueParts(ev({ actual: 0 }), t, 'en')).toEqual([]);
    });

    it('기준값이 있으면 실제 0도 싣는다', () => {
        expect(
            buildValueParts(ev({ previous: 1, actual: 0 }), t, 'en')
        ).toEqual(['previousPart:1', 'actualPart:0']);
    });
});

describe('buildValueParts — 단위', () => {
    it('한국어 화면의 K·M·B는 한국식 큰 단위로 풀어 쓴다', () => {
        expect(
            buildValueParts(
                ev({
                    estimate: 191,
                    previous: 1_720,
                    actual: 191.75,
                    unit: 'K',
                }),
                t,
                'ko'
            )
        ).toEqual([
            'forecastPart:19만 1,000',
            'previousPart:172만',
            'actualPart:19만 1,750',
        ]);
        expect(
            buildValueParts(
                ev({ actual: -257.5, previous: -404, unit: 'B' }),
                t,
                'ko'
            )
        ).toEqual(['previousPart:-4,040억', 'actualPart:-2,575억']);
        expect(
            buildValueParts(ev({ previous: 1.5, unit: 'M' }), t, 'ko')
        ).toEqual(['previousPart:150만']);
    });

    it('Index 접미사는 모든 로케일에서 뗀다', () => {
        expect(
            buildValueParts(ev({ estimate: 340.6, unit: 'Index' }), t, 'ko')
        ).toEqual(['forecastPart:340.6']);
        expect(
            buildValueParts(ev({ estimate: 340.6, unit: 'Index' }), t, 'en')
        ).toEqual(['forecastPart:340.6']);
    });

    it('다른 로케일의 K는 그대로 두고 %는 한국어에서도 그대로다', () => {
        expect(
            buildValueParts(
                ev({ actual: 191, previous: 1, unit: 'K' }),
                t,
                'en'
            )
        ).toEqual(['previousPart:1K', 'actualPart:191K']);
        expect(
            buildValueParts(ev({ previous: 0.3, unit: '%' }), t, 'ko')
        ).toEqual(['previousPart:0.3%']);
    });
});

describe('isRewrittenCalendarUnit', () => {
    it.each(['Index', 'K', 'M', 'B', 'T'])('%s는 다시 쓰는 단위다', unit => {
        expect(isRewrittenCalendarUnit(unit)).toBe(true);
    });

    it.each(['%', '', 'USD', 'constructor', 'toString'])(
        '%s는 그대로 둔다',
        unit => {
            expect(isRewrittenCalendarUnit(unit)).toBe(false);
        }
    );
});
