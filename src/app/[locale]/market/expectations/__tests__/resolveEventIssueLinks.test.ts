const mocks = vi.hoisted(() => ({
    loadActiveIssueSummaries: vi.fn(),
    loadIssueOddsLinksForExpectationsStatic: vi.fn(),
}));

vi.mock('@/entities/market-issue/api/marketIssueStaticCache', () => ({
    loadActiveIssueSummaries: mocks.loadActiveIssueSummaries,
}));
vi.mock('@/entities/market-expectations/api/issueOddsStaticCache', () => ({
    loadIssueOddsLinksForExpectationsStatic:
        mocks.loadIssueOddsLinksForExpectationsStatic,
}));

import {
    expectation,
    FIXTURE_AS_OF,
    fullInput,
} from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import { buildExpectationsDisplay } from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import {
    hideUnlinkedGeopolitics,
    resolveEventIssueLinks,
} from '../_lib/resolveEventIssueLinks';

const SHUTDOWN = expectation({
    family: 'event_odds',
    subject: 'event-shutdown:2026-12-12',
    resolvesAt: '2026-12-12T15:00:00.000Z',
    outcomes: [
        { key: 'yes', label: 'Yes', prob: 0.1 },
        { key: 'no', label: 'No', prob: 0.9 },
    ],
});

const WITH_EVENTS = buildExpectationsDisplay(
    fullInput({
        latest: {
            ...fullInput().latest,
            event_odds: { asOf: FIXTURE_AS_OF, items: [SHUTDOWN] },
        },
    })
);
const CEASEFIRE = expectation({
    family: 'event_odds',
    source: 'polymarket',
    market: 'global',
    subject: 'event:iran-ceasefire-by-march',
    resolvesAt: '2027-03-31T00:00:00.000Z',
    question: 'Iran ceasefire by March 31?',
    outcomes: [
        { key: 'yes', label: 'Yes', prob: 0.4 },
        { key: 'no', label: 'No', prob: 0.6 },
    ],
});
const WITH_GEOPOLITICS = buildExpectationsDisplay(
    fullInput({
        latest: {
            ...fullInput().latest,
            event_odds: { asOf: FIXTURE_AS_OF, items: [SHUTDOWN, CEASEFIRE] },
        },
    })
);
const ONLY_GEOPOLITICS = buildExpectationsDisplay(
    fullInput({
        latest: {
            ...fullInput().latest,
            event_odds: { asOf: FIXTURE_AS_OF, items: [CEASEFIRE] },
        },
    })
);
const eventRowIds = (
    display: ReturnType<typeof buildExpectationsDisplay> | null
) =>
    display?.sections
        .find(section => section.id === 'events')
        ?.rows.map(row => row.id);

const WITHOUT_EVENTS = buildExpectationsDisplay(fullInput());

const issue = (slug: string, titleKo: string) => ({
    slug,
    titleKo,
    summaryKo: '요약',
    lastSeen: '2026-12-10T10:00:00.000Z',
    indexable: true,
});
const link = (subject: string) => ({
    source: 'kalshi',
    subject,
    question: 'q',
    score: 2,
});

beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadActiveIssueSummaries.mockResolvedValue([]);
    mocks.loadIssueOddsLinksForExpectationsStatic.mockResolvedValue([]);
});

describe('resolveEventIssueLinks', () => {
    it('사건 구역 줄의 id(출처:대상)에 이슈 슬러그와 제목을 잇는다', async () => {
        mocks.loadActiveIssueSummaries.mockResolvedValue([
            issue('us-shutdown', '셧다운 위기'),
        ]);
        mocks.loadIssueOddsLinksForExpectationsStatic.mockResolvedValue([
            link('event-shutdown:2026-12-12'),
        ]);

        expect(await resolveEventIssueLinks(WITH_EVENTS)).toEqual({
            'kalshi:event-shutdown:2026-12-12': {
                slug: 'us-shutdown',
                title: '셧다운 위기',
            },
        });
        expect(
            mocks.loadIssueOddsLinksForExpectationsStatic
        ).toHaveBeenCalledWith('us-shutdown');
    });

    it('한 줄에 이슈가 여럿 이어지면 먼저 나온(최근) 이슈 하나만 쓴다', async () => {
        mocks.loadActiveIssueSummaries.mockResolvedValue([
            issue('newer', '최근 이슈'),
            issue('older', '오래된 이슈'),
        ]);
        mocks.loadIssueOddsLinksForExpectationsStatic.mockResolvedValue([
            link('event-shutdown:2026-12-12'),
        ]);

        const links = await resolveEventIssueLinks(WITH_EVENTS);

        expect(links['kalshi:event-shutdown:2026-12-12']).toEqual({
            slug: 'newer',
            title: '최근 이슈',
        });
    });

    it('이슈가 셋 이상이어도 겹치는 줄은 가장 먼저 나온 이슈를 쓰고 겹치지 않는 줄은 각자 잇는다', async () => {
        mocks.loadActiveIssueSummaries.mockResolvedValue([
            issue('first', '첫째'),
            issue('second', '둘째'),
            issue('third', '셋째'),
        ]);
        mocks.loadIssueOddsLinksForExpectationsStatic.mockImplementation(
            async (slug: string) =>
                slug === 'second'
                    ? [link('event-other:1')]
                    : [link('event-shutdown:2026-12-12')]
        );

        const links = await resolveEventIssueLinks(WITH_EVENTS);

        expect(links).toEqual({
            'kalshi:event-shutdown:2026-12-12': {
                slug: 'first',
                title: '첫째',
            },
            'kalshi:event-other:1': { slug: 'second', title: '둘째' },
        });
    });

    it('사건 구역이 없으면 이슈를 읽지 않는다', async () => {
        expect(await resolveEventIssueLinks(WITHOUT_EVENTS)).toEqual({});
        expect(await resolveEventIssueLinks(null)).toEqual({});
        expect(mocks.loadActiveIssueSummaries).not.toHaveBeenCalled();
    });

    it('활성 이슈가 없거나 이은 시장이 없으면 빈 값이다', async () => {
        expect(await resolveEventIssueLinks(WITH_EVENTS)).toEqual({});

        mocks.loadActiveIssueSummaries.mockResolvedValue([
            issue('us-shutdown', '셧다운 위기'),
        ]);
        expect(await resolveEventIssueLinks(WITH_EVENTS)).toEqual({});
    });
});

describe('hideUnlinkedGeopolitics', () => {
    const LINK = {
        'polymarket:event:iran-ceasefire-by-march': {
            slug: 'iran',
            title: '이란 휴전',
        },
    };

    it('이슈에 이어지지 않은 Polymarket 지정학 줄은 사건 구역에서 뺀다(Kalshi 줄은 둔다)', () => {
        expect(eventRowIds(WITH_GEOPOLITICS)).toEqual([
            'kalshi:event-shutdown:2026-12-12',
            'polymarket:event:iran-ceasefire-by-march',
        ]);
        expect(
            eventRowIds(hideUnlinkedGeopolitics(WITH_GEOPOLITICS, {}))
        ).toEqual(['kalshi:event-shutdown:2026-12-12']);
    });

    it('활성 이슈가 이어진 지정학 줄은 둔다', () => {
        expect(
            eventRowIds(hideUnlinkedGeopolitics(WITH_GEOPOLITICS, LINK))
        ).toEqual([
            'kalshi:event-shutdown:2026-12-12',
            'polymarket:event:iran-ceasefire-by-march',
        ]);
    });

    it('남은 줄이 없으면 사건 구역을 내리고 다른 구역은 그대로다', () => {
        const hidden = hideUnlinkedGeopolitics(ONLY_GEOPOLITICS, {});

        expect(eventRowIds(hidden)).toBeUndefined();
        expect(hidden?.sections.map(section => section.id)).toEqual(
            ONLY_GEOPOLITICS.sections
                .map(section => section.id)
                .filter(id => id !== 'events')
        );
    });

    it('값이 없으면 null이다', () => {
        expect(hideUnlinkedGeopolitics(null, {})).toBeNull();
    });
});
