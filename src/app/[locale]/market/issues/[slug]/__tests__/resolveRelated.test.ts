const mocks = vi.hoisted(() => ({
    loadGuideCatalog: vi.fn(),
    loadMarketExpectationsStatic: vi.fn(),
    loadIssueOddsLinksStatic: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/entities/guide/api', () => ({
    loadGuideCatalog: mocks.loadGuideCatalog,
}));
vi.mock('@/entities/market-expectations/api/issueOddsStaticCache', () => ({
    loadIssueOddsLinksStatic: mocks.loadIssueOddsLinksStatic,
}));
vi.mock('@/entities/market-expectations/api/loadMarketExpectations', () => ({
    loadMarketExpectationsStatic: mocks.loadMarketExpectationsStatic,
}));

import { issueRecord } from '@/__tests__/fixtures/marketIssueFixtures';
import {
    expectation,
    FIXTURE_AS_OF,
    fullInput,
} from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import { buildExpectationsDisplay } from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import { resolveIssueRelated } from '../_lib/resolveRelated';

const SHUTDOWN = expectation({
    family: 'event_odds',
    subject: 'event-shutdown:2026-12-12',
    resolvesAt: '2026-12-12T15:00:00.000Z',
    question: 'Government shutdown on Dec 12, 2026?',
    outcomes: [
        { key: 'yes', label: 'Yes', prob: 0.1 },
        { key: 'no', label: 'No', prob: 0.9 },
    ],
});

const DISPLAY = buildExpectationsDisplay(
    fullInput({
        latest: {
            ...fullInput().latest,
            event_odds: { asOf: FIXTURE_AS_OF, items: [SHUTDOWN] },
        },
    })
);

const SHUTDOWN_LINK = {
    source: 'kalshi',
    subject: 'event-shutdown:2026-12-12',
    question: 'Government shutdown on Dec 12, 2026? (이을 때 본 문장)',
    score: 2,
};

function catalog(...slugs: string[]) {
    return {
        entries: slugs.map(slug => ({
            slug,
            category: 'macro',
            title: `${slug} 해설`,
        })),
    };
}

beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadMarketExpectationsStatic.mockResolvedValue({
        status: 'found',
        value: DISPLAY,
    });
    mocks.loadGuideCatalog.mockResolvedValue(catalog('fomc'));
    mocks.loadIssueOddsLinksStatic.mockResolvedValue([]);
});

describe('resolveIssueRelated', () => {
    it('통화정책 이슈는 가까운 FOMC 행과 FOMC 해설을 돌려준다', async () => {
        const related = await resolveIssueRelated(
            issueRecord({ topic: 'monetary_policy' })
        );

        expect(related.expectation?.meaning.kind).toBe('fomc');
        expect(related.guide).toEqual({ slug: 'fomc', title: 'fomc 해설' });
    });

    it('한국 통화정책(금통위) 이슈에는 FOMC 행도 FOMC 해설도 사건 확률도 잇지 않고 저장소도 읽지 않는다', async () => {
        mocks.loadIssueOddsLinksStatic.mockResolvedValue([SHUTDOWN_LINK]);

        const related = await resolveIssueRelated(
            issueRecord({ topic: 'monetary_policy', market: 'kr' })
        );

        expect(related).toEqual({
            expectation: null,
            eventOdds: [],
            guide: null,
        });
        expect(mocks.loadMarketExpectationsStatic).not.toHaveBeenCalled();
        expect(mocks.loadGuideCatalog).not.toHaveBeenCalled();
        expect(mocks.loadIssueOddsLinksStatic).not.toHaveBeenCalled();
    });

    it('한국 지표 서프라이즈 이슈에는 미국 CPI 행·해설을 잇지 않는다', async () => {
        mocks.loadGuideCatalog.mockResolvedValue(catalog('cpi'));

        const related = await resolveIssueRelated(
            issueRecord({
                topic: 'macro_surprise',
                market: 'kr',
                titleKo: '소비자물가(CPI) 상승률 둔화',
            })
        );

        expect(related).toEqual({
            expectation: null,
            eventOdds: [],
            guide: null,
        });
    });

    it('시장 기대와 무관한 주제는 두 저장소를 읽지 않는다', async () => {
        const related = await resolveIssueRelated(
            issueRecord({ topic: 'war_conflict', titleKo: '중동 전쟁 확대' })
        );

        expect(related).toEqual({
            expectation: null,
            eventOdds: [],
            guide: null,
        });
        expect(mocks.loadMarketExpectationsStatic).not.toHaveBeenCalled();
        expect(mocks.loadGuideCatalog).not.toHaveBeenCalled();
    });

    it('가이드에 해설이 없거나 읽지 못했으면 링크 없이 시장 기대만 돌려준다', async () => {
        mocks.loadGuideCatalog.mockResolvedValue(catalog('cpi'));

        const related = await resolveIssueRelated(
            issueRecord({ topic: 'monetary_policy' })
        );

        expect(related.guide).toBeNull();
        expect(related.expectation).not.toBeNull();

        mocks.loadGuideCatalog.mockResolvedValue(null);
        expect(
            (
                await resolveIssueRelated(
                    issueRecord({ topic: 'monetary_policy' })
                )
            ).guide
        ).toBeNull();
    });

    it('시장 기대를 읽지 못해도(degraded) 이슈는 해설 링크만으로 나간다', async () => {
        mocks.loadMarketExpectationsStatic.mockResolvedValue({
            status: 'degraded',
        });

        const related = await resolveIssueRelated(
            issueRecord({ topic: 'monetary_policy' })
        );

        expect(related.expectation).toBeNull();
        expect(related.guide?.slug).toBe('fomc');
    });

    it('지표 서프라이즈는 제목에 지표 이름이 있을 때만 해설을 잇는다', async () => {
        mocks.loadGuideCatalog.mockResolvedValue(catalog('cpi', 'ppi'));

        const named = await resolveIssueRelated(
            issueRecord({
                topic: 'macro_surprise',
                titleKo: '미국 CPI 예상 상회',
            })
        );
        const unnamed = await resolveIssueRelated(
            issueRecord({ topic: 'macro_surprise', titleKo: '도매물가 급등' })
        );

        expect(named.guide?.slug).toBe('cpi');
        expect(unnamed.guide).toBeNull();
    });

    describe('이어진 사건 확률', () => {
        it('이슈에 이어진 시장은 시장 기대 화면의 줄에 이을 때 본 원래 질문을 얹어 돌려준다', async () => {
            mocks.loadIssueOddsLinksStatic.mockResolvedValue([SHUTDOWN_LINK]);

            const related = await resolveIssueRelated(
                issueRecord({ topic: 'fiscal', slug: 'us-shutdown' })
            );

            expect(mocks.loadIssueOddsLinksStatic).toHaveBeenCalledWith(
                'us-shutdown'
            );
            expect(related.eventOdds).toHaveLength(1);
            expect(related.eventOdds[0]).toMatchObject({
                id: 'kalshi:event-shutdown:2026-12-12',
                sourceKind: 'prediction_market',
                question: SHUTDOWN_LINK.question,
            });
            // 주제가 시장 기대와 이어지지 않는 이슈라 금리·지표 줄은 없다.
            expect(related.expectation).toBeNull();
        });

        it('통화정책 이슈는 FOMC 줄과 이어진 사건 확률을 함께 돌려준다', async () => {
            mocks.loadIssueOddsLinksStatic.mockResolvedValue([SHUTDOWN_LINK]);

            const related = await resolveIssueRelated(
                issueRecord({ topic: 'monetary_policy' })
            );

            expect(related.expectation?.meaning.kind).toBe('fomc');
            expect(related.eventOdds).toHaveLength(1);
        });

        it('이은 시장이 화면 값에 더는 없으면 그 줄은 빠진다', async () => {
            mocks.loadIssueOddsLinksStatic.mockResolvedValue([
                { ...SHUTDOWN_LINK, subject: 'event-shutdown:2099-01-01' },
            ]);

            const related = await resolveIssueRelated(
                issueRecord({ topic: 'fiscal' })
            );

            expect(related.eventOdds).toEqual([]);
        });

        it('시장 기대를 읽지 못하면(degraded) 사건 확률 없이 나간다', async () => {
            mocks.loadIssueOddsLinksStatic.mockResolvedValue([SHUTDOWN_LINK]);
            mocks.loadMarketExpectationsStatic.mockResolvedValue({
                status: 'degraded',
            });

            const related = await resolveIssueRelated(
                issueRecord({ topic: 'fiscal' })
            );

            expect(related.eventOdds).toEqual([]);
        });

        it('이은 시장이 없고 주제도 무관하면 시장 기대를 읽지 않는다', async () => {
            await resolveIssueRelated(issueRecord({ topic: 'fiscal' }));

            expect(mocks.loadMarketExpectationsStatic).not.toHaveBeenCalled();
        });
    });
});
