const mocks = vi.hoisted(() => ({
    loadGuideCatalog: vi.fn(),
    loadMarketExpectationsStatic: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/entities/guide/api', () => ({
    loadGuideCatalog: mocks.loadGuideCatalog,
}));
vi.mock('@/entities/market-expectations/api/loadMarketExpectations', () => ({
    loadMarketExpectationsStatic: mocks.loadMarketExpectationsStatic,
}));

import { issueRecord } from '@/__tests__/fixtures/marketIssueFixtures';
import { fullInput } from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import { buildExpectationsDisplay } from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import { resolveIssueRelated } from '../_lib/resolveRelated';

const DISPLAY = buildExpectationsDisplay(fullInput());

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
});

describe('resolveIssueRelated', () => {
    it('통화정책 이슈는 가까운 FOMC 행과 FOMC 해설을 돌려준다', async () => {
        const related = await resolveIssueRelated(
            issueRecord({ topic: 'monetary_policy' })
        );

        expect(related.expectation?.meaning.kind).toBe('fomc');
        expect(related.guide).toEqual({ slug: 'fomc', title: 'fomc 해설' });
    });

    it('시장 기대와 무관한 주제는 두 저장소를 읽지 않는다', async () => {
        const related = await resolveIssueRelated(
            issueRecord({ topic: 'war_conflict', titleKo: '중동 전쟁 확대' })
        );

        expect(related).toEqual({ expectation: null, guide: null });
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
});
