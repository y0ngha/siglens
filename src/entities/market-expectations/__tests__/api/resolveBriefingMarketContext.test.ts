import type { AnalysisMarketContext } from '@y0ngha/siglens-core';
import { resolveBriefingMarketContext } from '@/entities/market-expectations/api/resolveBriefingMarketContext';

const { mockResolve } = vi.hoisted(() => ({ mockResolve: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock(
    '@/entities/market-expectations/api/resolveAnalysisMarketContext',
    () => ({ resolveAnalysisMarketContext: mockResolve })
);

const NOW = new Date('2026-12-11T00:00:00Z');
const CONTEXT = { events: [] } as unknown as AnalysisMarketContext;

describe('resolveBriefingMarketContext', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('맥락이 있으면 { marketContext }로 감싸 돌려준다', async () => {
        mockResolve.mockResolvedValue(CONTEXT);

        const option = await resolveBriefingMarketContext(NOW);

        expect(option.marketContext).toBe(CONTEXT);
    });

    it('맥락이 없으면(스위치 꺼짐·읽기 실패) 키 없는 빈 객체다 — 프롬프트와 캐시 키가 그대로다', async () => {
        mockResolve.mockResolvedValue(undefined);

        const option = await resolveBriefingMarketContext(NOW);

        expect(option).toEqual({});
        expect('marketContext' in option).toBe(false);
    });

    it('브리핑은 시장 전체라 주식 자산, 종목 없음으로 읽는다', async () => {
        mockResolve.mockResolvedValue(undefined);

        await resolveBriefingMarketContext(NOW);

        expect(mockResolve).toHaveBeenCalledWith({
            assetClass: 'equity',
            now: NOW,
        });
    });
});
