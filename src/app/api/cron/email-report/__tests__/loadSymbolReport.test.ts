import {
    loadSymbolReport,
    type SymbolReportSources,
} from '@/app/api/cron/email-report/loadSymbolReport';
import type { ShareableAnalysisRow } from '@/entities/analysis/analysisHistoryRepository';
import {
    SNAPSHOT_MAX_AGE_MS,
    type SeoAnalysisSnapshot,
} from '@/entities/seo-snapshot/model';

const NOW = new Date('2026-10-08T00:00:00.000Z');

/** 회원 등급이 만든 이력 행처럼 가격대가 든 원본 결과. */
function memberResult(overrides: Record<string, unknown> = {}) {
    return {
        summary: '기술적 요약',
        trend: 'bullish',
        // 감지되지 않은 판정은 메일에 싣지 않는다(WP-16: "이 패턴은 보이지 않아요" 문장 방지).
        patternSummaries: [
            {
                patternName: 'cup',
                detected: false,
                summary: '컵 패턴은 보이지 않아요',
            },
            { patternName: 'cup', detected: true, summary: '컵 패턴' },
        ],
        strategyResults: [],
        keyLevels: { support: [{ price: 91.23, reason: '지지' }] },
        priceTargets: { bullish: { targets: [{ price: 133.7, basis: 'b' }] } },
        actionRecommendation: {
            entry: { entryPrices: [{ price: 95.55 }] },
            exit: { stopLoss: { price: 85.44 } },
        },
        analyzedAt: '2026-10-07T20:40:00.000Z',
        ...overrides,
    };
}

function sharedRow(
    result: unknown = memberResult(),
    generatedAt = new Date('2026-10-07T21:00:00.000Z')
): ShareableAnalysisRow {
    return { symbol: 'AAPL', generatedAt, tier: 'pro', result };
}

function optionsSnapshot(): SeoAnalysisSnapshot {
    return {
        symbol: 'AAPL',
        tab: 'options',
        locale: 'ko',
        content: { summary: '옵션 요약', perExpiration: [], signals: [] },
        plain: null,
        model: 'm',
        generatedAt: new Date('2026-10-07T21:00:00.000Z'),
        firstGeneratedAt: null,
        updatedAt: new Date('2026-10-07T21:00:00.000Z'),
    };
}

function sources(
    overrides: Partial<SymbolReportSources> = {}
): SymbolReportSources {
    return {
        findSnapshots: vi.fn().mockResolvedValue([optionsSnapshot()]),
        findSharedTechnical: vi.fn().mockResolvedValue(sharedRow()),
        getNews: vi.fn().mockResolvedValue([]),
        getOptionsMetrics: vi.fn().mockResolvedValue(null),
        ...overrides,
    };
}

describe('loadSymbolReport', () => {
    it('공유 분석 이력의 기술적 분석과 옵션 스냅샷 산문을 싣는다(쉬운 설명은 비운다)', async () => {
        const src = sources();

        const report = await loadSymbolReport('AAPL', 'ja', NOW, src);

        expect(src.findSnapshots).toHaveBeenCalledWith('AAPL', 'ja');
        expect(src.getNews).toHaveBeenCalledWith('AAPL', 'ja');
        expect(report.technical?.summary).toBe('기술적 요약');
        expect(report.technical?.patterns).toEqual(['컵 패턴']);
        expect(report.plain).toBeNull();
        expect(report.options?.summary).toBe('옵션 요약');
        expect(report.analyzedAt).toBe('2026-10-07T20:40:00.000Z');
    });

    it('기술적 분석은 7일 전부터의 맞춤 아닌 분석으로 한 번만 조회한다', async () => {
        const src = sources();

        await loadSymbolReport('AAPL', 'ko', NOW, src);

        expect(src.findSharedTechnical).toHaveBeenCalledTimes(1);
        expect(src.findSharedTechnical).toHaveBeenCalledWith(
            'AAPL',
            'ko',
            new Date(NOW.getTime() - SNAPSHOT_MAX_AGE_MS)
        );
    });

    it('이력 행은 무료 등급으로 걸러 쓴다 — 가격대는 걸러지고 산문은 남는다', async () => {
        const src = sources();

        const report = await loadSymbolReport('AAPL', 'ko', NOW, src);

        expect(report.technical?.summary).toBe('기술적 요약');
        const serialized = JSON.stringify(report);
        for (const price of ['91.23', '133.7', '95.55', '85.44']) {
            expect(serialized).not.toContain(price);
        }
    });

    it('걸러지지 않는 결과(객체가 아님)는 원본을 싣지 않고 분석 칸을 비운다', async () => {
        const src = sources({
            findSharedTechnical: vi.fn().mockResolvedValue(sharedRow('broken')),
        });

        const report = await loadSymbolReport('AAPL', 'ko', NOW, src);

        expect(report.technical).toBeNull();
        expect(report.analyzedAt).toBeNull();
    });

    it('분석 시각은 분석 내용에서 읽는다 — 이력 행의 저장 시각(generatedAt)이 아니다', async () => {
        const src = sources({
            findSharedTechnical: vi.fn().mockResolvedValue(
                sharedRow(
                    memberResult({
                        analyzedAt: '2026-10-05T01:00:00.000Z',
                    }),
                    new Date('2026-10-07T23:59:00.000Z')
                )
            ),
        });

        const report = await loadSymbolReport('AAPL', 'ko', NOW, src);

        expect(report.analyzedAt).toBe('2026-10-05T01:00:00.000Z');
    });

    it('분석 내용에 시각이 없거나 깨졌으면 행의 시각으로 대신하지 않고 비운다', async () => {
        const src = sources({
            findSharedTechnical: vi
                .fn()
                .mockResolvedValue(
                    sharedRow(memberResult({ analyzedAt: 'not-a-date' }))
                ),
        });

        const report = await loadSymbolReport('AAPL', 'ko', NOW, src);

        expect(report.technical?.summary).toBe('기술적 요약');
        expect(report.analyzedAt).toBeNull();
    });

    it('공유 분석이 없으면(7일 안 행 없음) 분석 칸만 비우고 옵션은 싣는다', async () => {
        const src = sources({
            findSharedTechnical: vi.fn().mockResolvedValue(null),
        });

        const report = await loadSymbolReport('AAPL', 'ko', NOW, src);

        expect(report.technical).toBeNull();
        expect(report.plain).toBeNull();
        expect(report.analyzedAt).toBeNull();
        expect(report.options?.summary).toBe('옵션 요약');
    });

    it('신선해도 기술 분석 내용을 읽을 수 없으면 분석 칸을 비운다', async () => {
        const src = sources({
            findSharedTechnical: vi
                .fn()
                .mockResolvedValue(
                    sharedRow(
                        memberResult({ summary: 42, patternSummaries: [] })
                    )
                ),
        });

        const report = await loadSymbolReport('AAPL', 'ko', NOW, src);

        expect(report.technical).toBeNull();
        expect(report.analyzedAt).toBeNull();
    });

    it('옵션 스냅샷이 최대 보관 기간보다 오래되면 옵션 산문은 쓰지 않는다', async () => {
        const stale = new Date(NOW.getTime() - SNAPSHOT_MAX_AGE_MS - 1);
        const src = sources({
            findSnapshots: vi
                .fn()
                .mockResolvedValue([
                    { ...optionsSnapshot(), generatedAt: stale },
                ]),
        });

        const report = await loadSymbolReport('AAPL', 'ko', NOW, src);

        expect(report.options).toBeNull();
        expect(report.technical).not.toBeNull();
    });

    it('옵션 스냅샷 경계값(정확히 최대 보관 기간)은 신선한 것으로 본다', async () => {
        const edge = new Date(NOW.getTime() - SNAPSHOT_MAX_AGE_MS);
        const src = sources({
            findSnapshots: vi
                .fn()
                .mockResolvedValue([
                    { ...optionsSnapshot(), generatedAt: edge },
                ]),
        });

        const report = await loadSymbolReport('AAPL', 'ko', NOW, src);

        expect(report.options?.summary).toBe('옵션 요약');
    });

    it('한 소스가 실패해도 다른 섹션은 채운다', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const src = sources({
            getNews: vi.fn().mockRejectedValue(new Error('db down')),
        });

        const report = await loadSymbolReport('AAPL', 'ko', NOW, src);

        expect(report.news).toEqual([]);
        expect(report.technical?.summary).toBe('기술적 요약');
    });

    it('스냅샷 조회가 실패하면 옵션 칸만 비우고 기술적 분석은 싣는다', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const src = sources({
            findSnapshots: vi.fn().mockRejectedValue(new Error('db down')),
        });

        const report = await loadSymbolReport('AAPL', 'ko', NOW, src);

        expect(report.options).toBeNull();
        expect(report.technical?.summary).toBe('기술적 요약');
    });

    it('공유 분석 조회가 실패하면 분석 칸만 비운다', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const src = sources({
            findSharedTechnical: vi
                .fn()
                .mockRejectedValue(new Error('db down')),
        });

        const report = await loadSymbolReport('AAPL', 'ko', NOW, src);

        expect(report.technical).toBeNull();
        expect(report.options?.summary).toBe('옵션 요약');
    });
});
