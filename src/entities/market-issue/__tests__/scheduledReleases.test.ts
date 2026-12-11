import { isScheduledMarketEvent } from '@y0ngha/siglens-core';
import {
    classifyCalendarEvent,
    findScheduledRelease,
    toScheduledReleases,
    type ScheduledRelease,
} from '../lib/scheduledReleases';

const HOUR = 3_600_000;
const FOMC_AT = new Date('2026-12-09T19:00:00Z');
const BOK_AT = new Date('2026-11-26T01:00:00Z');
const CPI_AT = new Date('2026-12-10T13:30:00Z');

describe('classifyCalendarEvent', () => {
    it.each([
        ['US', 'Fed Interest Rate Decision', 'fomc'],
        ['US', 'CPI s.a (Nov)', 'cpi'],
        ['US', 'Inflation Rate MoM (Nov)', 'cpi'],
        ['US', 'Non Farm Payrolls (Nov)', 'jobs'],
        ['US', 'Nonfarm Payrolls', 'jobs'],
        ['US', 'Unemployment Rate (Nov)', 'jobs'],
        ['KR', 'Interest Rate Decision', 'bok'],
    ] as const)('%s %j는 %j다', (country, event, kind) => {
        expect(classifyCalendarEvent(country, event)).toBe(kind);
    });

    it('큰 일정이 아닌 행은 null이다', () => {
        expect(
            classifyCalendarEvent('US', 'Initial Jobless Claims')
        ).toBeNull();
        expect(classifyCalendarEvent('KR', 'Exports YoY')).toBeNull();
    });

    it('미국 행에서 Fed 표기가 없는 금리 결정은 연준 일정으로 읽지 않는다', () => {
        expect(
            classifyCalendarEvent('US', 'Interest Rate Decision')
        ).toBeNull();
    });
});

describe('toScheduledReleases', () => {
    it('UTC 벽시계 문자열을 시각으로 읽고 같은 (종류, 시각)은 한 번만 낸다', () => {
        const releases = toScheduledReleases(
            [
                {
                    country: 'US',
                    dateEt: '2026-12-04 13:30:00',
                    event: 'Non Farm Payrolls (Nov)',
                },
                {
                    country: 'US',
                    dateEt: '2026-12-04 13:30:00',
                    event: 'Unemployment Rate (Nov)',
                },
                {
                    country: 'US',
                    dateEt: '2026-12-09 19:00:00',
                    event: 'Fed Interest Rate Decision',
                },
            ],
            'us'
        );

        expect(releases).toEqual([
            { at: new Date('2026-12-04T13:30:00Z'), kind: 'jobs' },
            { at: FOMC_AT, kind: 'fomc' },
        ]);
    });

    it('시각을 못 읽는 행과 큰 일정이 아닌 행은 뺀다', () => {
        expect(
            toScheduledReleases(
                [
                    {
                        country: 'US',
                        dateEt: 'not-a-date',
                        event: 'CPI s.a (Nov)',
                    },
                    {
                        country: 'US',
                        dateEt: '2026-12-10 13:30:00',
                        event: 'PPI (Nov)',
                    },
                ],
                'us'
            )
        ).toEqual([]);
    });

    const MARKET_ROWS = [
        {
            country: 'KR',
            dateEt: '2026-11-26 01:00:00',
            event: 'Interest Rate Decision',
        },
        {
            country: 'US',
            dateEt: '2026-12-09 19:00:00',
            event: 'Fed Interest Rate Decision',
        },
        {
            country: 'US',
            dateEt: '2026-12-10 13:30:00',
            event: 'CPI s.a (Nov)',
        },
    ] as const;

    it('미국은 금통위를 빌려주지 않는다(FOMC·CPI만)', () => {
        expect(toScheduledReleases(MARKET_ROWS, 'us').map(r => r.kind)).toEqual(
            ['fomc', 'cpi']
        );
    });

    it('한국은 금통위와 FOMC만이고 미국 CPI는 빌려주지 않는다', () => {
        expect(toScheduledReleases(MARKET_ROWS, 'kr').map(r => r.kind)).toEqual(
            ['bok', 'fomc']
        );
    });

    it('한국의 FOMC는 core 한국 일정 이름에 드는 행만이다', () => {
        expect(
            toScheduledReleases(
                [
                    {
                        country: 'US',
                        dateEt: '2026-12-09 19:00:00',
                        event: 'Fed Interest Rate Decision',
                    },
                ],
                'kr'
            )
        ).toEqual([{ at: FOMC_AT, kind: 'fomc' }]);
    });
});

describe('toScheduledReleases: 한국 FOMC와 core 한국 일정 목록의 정렬', () => {
    it.each([
        'Fed Interest Rate Decision',
        'Fed Interest Rate Decision (Upper)',
        'FOMC Interest Rate Decision',
        'fomc interest rate decision (lower)',
    ])(
        '분류기가 FOMC로 읽는 %j는 core 한국 목록에도 있어 한국에서 그대로 싣는다',
        event => {
            expect(classifyCalendarEvent('US', event)).toBe('fomc');
            expect(isScheduledMarketEvent('kr', event)).toBe(true);
            expect(
                toScheduledReleases(
                    [{ country: 'US', dateEt: '2026-12-09 19:00:00', event }],
                    'kr'
                )
            ).toEqual([{ at: FOMC_AT, kind: 'fomc' }]);
        }
    );
});

describe('findScheduledRelease', () => {
    const releases: ScheduledRelease[] = [
        { at: BOK_AT, kind: 'bok' },
        { at: FOMC_AT, kind: 'fomc' },
        { at: CPI_AT, kind: 'cpi' },
    ];
    const afterMs = 24 * HOUR;
    const base = {
        topic: 'monetary_policy',
        eventKey: 'fomc-rate-decision-2026-12',
        articleTimes: [new Date('2026-12-09T19:05:00Z')],
        releases,
        now: new Date('2026-12-09T20:00:00Z'),
        afterMs,
    } as const;

    it('주제가 맞고 사건 키가 발표를 이름으로 가리키고 발표 뒤 기사가 있으면 그 발표를 돌려준다', () => {
        expect(findScheduledRelease(base)).toEqual({
            at: FOMC_AT,
            kind: 'fomc',
        });
    });

    it('주제만 맞고 사건 키가 발표를 가리키지 않으면 빌려주지 않는다', () => {
        expect(
            findScheduledRelease({
                ...base,
                eventKey: 'us-china-trade-truce-2026-12',
            })
        ).toBeNull();
    });

    it('연준 사건 키는 같은 주제의 한국은행 일정에 올라타지 않는다', () => {
        const result = findScheduledRelease({
            ...base,
            releases: [{ at: new Date('2026-12-09T01:00:00Z'), kind: 'bok' }],
            articleTimes: [new Date('2026-12-09T02:00:00Z')],
        });

        expect(result).toBeNull();
    });

    it('사건 키가 없으면 빌려주지 않는다', () => {
        expect(findScheduledRelease({ ...base, eventKey: null })).toBeNull();
    });

    it('주제가 그 일정의 주제가 아니면 사건 키가 맞아도 빌려주지 않는다', () => {
        expect(findScheduledRelease({ ...base, topic: 'fiscal' })).toBeNull();
    });

    it('발표가 아직 나지 않았으면(at > now) 빌려주지 않는다', () => {
        expect(
            findScheduledRelease({
                ...base,
                now: new Date('2026-12-09T18:59:59Z'),
            })
        ).toBeNull();
    });

    it('지금이 정확히 발표 시각이면 이미 난 발표로 본다', () => {
        expect(findScheduledRelease({ ...base, now: FOMC_AT })).toEqual({
            at: FOMC_AT,
            kind: 'fomc',
        });
    });

    it('발표 시각 정각의 기사는 창 안, 1초 앞선 기사는 창 밖이다', () => {
        expect(
            findScheduledRelease({ ...base, articleTimes: [FOMC_AT] })
        ).not.toBeNull();
        expect(
            findScheduledRelease({
                ...base,
                articleTimes: [new Date(FOMC_AT.getTime() - 1000)],
            })
        ).toBeNull();
    });

    it('발표 24시간 뒤 정각의 기사는 창 안, 1초 뒤 기사는 창 밖이다', () => {
        const edge = new Date(FOMC_AT.getTime() + afterMs);
        const now = new Date(FOMC_AT.getTime() + 30 * HOUR);

        expect(
            findScheduledRelease({ ...base, now, articleTimes: [edge] })
        ).not.toBeNull();
        expect(
            findScheduledRelease({
                ...base,
                now,
                articleTimes: [new Date(edge.getTime() + 1000)],
            })
        ).toBeNull();
    });

    it('거시 서프라이즈 주제는 CPI 키가 맞는 CPI 일정을 빌린다', () => {
        const result = findScheduledRelease({
            ...base,
            topic: 'macro_surprise',
            eventKey: 'us-cpi-november-2026',
            articleTimes: [new Date('2026-12-10T14:00:00Z')],
            now: new Date('2026-12-10T15:00:00Z'),
        });

        expect(result).toEqual({ at: CPI_AT, kind: 'cpi' });
    });
});
