vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
    headers: vi.fn(async () => new Headers()),
}));
vi.mock('@/entities/economy/api/economySnapshotCache');
vi.mock('@/entities/economy/api/macroBriefingStaticCache', () => ({
    readMacroBriefingSeed: vi.fn(),
}));
vi.mock('@y0ngha/siglens-core', async () => {
    const actual = await vi.importActual<typeof import('@y0ngha/siglens-core')>(
        '@y0ngha/siglens-core'
    );
    return {
        ...actual,
        runMacroBriefing: vi.fn(),
        peekMacroBriefingCacheEntry: vi.fn(),
    };
});

import {
    peekMacroBriefingCacheEntry,
    runMacroBriefing,
    type EconomySnapshot,
} from '@y0ngha/siglens-core';
import { headers } from 'next/headers';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { getEconomySnapshot } from '@/entities/economy/api/economySnapshotCache';
import { generateMacroBriefing } from '@/entities/economy/api/generateMacroBriefing';
import { readMacroBriefingSeed } from '@/entities/economy/api/macroBriefingStaticCache';
import type { BriefingMarketContextOption } from '@/shared/lib/types';

const mockHeaders = vi.mocked(headers);
const mockGetSnapshot = vi.mocked(getEconomySnapshot);
const mockSubmit = vi.mocked(runMacroBriefing);
const mockPeek = vi.mocked(peekMacroBriefingCacheEntry);

const SNAPSHOT: EconomySnapshot = {
    indicators: [],
    treasury: null,
    calendar: [],
};

describe('generateMacroBriefing', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetSnapshot.mockResolvedValue(SNAPSHOT);
    });

    // UA로 가르지 않는다 — 봇 판정이 참이어도 사람과 같은 브리핑을 받는다
    // (Googlebot 렌더가 차단 안내문을 색인하던 회귀 방지, 2026-09-17).
    it('봇 UA여도 snapshot을 입력으로 runMacroBriefing을 호출한다', async () => {
        // `isBot`은 목하지 않는다 — 진짜 판정기에 Googlebot UA를 넘겨, 누가 UA
        // 분기를 되살리면 이 테스트가 실패하게 한다.
        mockHeaders.mockResolvedValueOnce(
            new Headers({
                'user-agent':
                    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
            }) as never
        );
        mockSubmit.mockResolvedValue({
            status: 'cached',
            briefing: { summary: 'ok' } as never,
            generatedAt: '2025-01-01',
        });
        const result = await generateMacroBriefing(undefined, {});
        expect(mockSubmit).toHaveBeenCalledWith(SNAPSHOT, {
            signal: undefined,
        });
        expect(result).toEqual({
            briefing: {
                status: 'cached',
                briefing: { summary: 'ok' },
                generatedAt: '2025-01-01',
            },
        });
    });

    it('snapshot을 입력으로 runMacroBriefing 호출', async () => {
        mockSubmit.mockResolvedValue({
            status: 'done',
            briefing: { summary: 'ok' } as never,
            generatedAt: '2025-01-01',
        });
        const result = await generateMacroBriefing(undefined, {});
        expect(mockSubmit).toHaveBeenCalledWith(SNAPSHOT, {
            signal: undefined,
        });
        expect(result).toEqual({
            briefing: {
                status: 'done',
                briefing: { summary: 'ok' },
                generatedAt: '2025-01-01',
            },
        });
    });

    it('호출부가 넘긴 시장 기대 맥락을 runMacroBriefing 옵션에 그대로 싣는다(peek와 같은 값)', async () => {
        const option = {
            marketContext: { events: [] },
        } as unknown as BriefingMarketContextOption;
        mockSubmit.mockResolvedValue({
            status: 'done',
            briefing: { summary: 'ok' } as never,
            generatedAt: '2025-01-01',
        });

        await generateMacroBriefing(undefined, option);

        expect(mockSubmit).toHaveBeenCalledWith(SNAPSHOT, {
            signal: undefined,
            marketContext: option.marketContext,
        });
    });

    describe('cacheOnly이면 (봇 스트림 요청)', () => {
        const option = {
            marketContext: { events: [] },
        } as unknown as BriefingMarketContextOption;
        const briefing = { summary: 'ok' } as never;
        const mockSeed = vi.mocked(readMacroBriefingSeed);

        beforeEach(() => {
            mockSeed.mockResolvedValue(null);
        });

        it('캐시 적중이면 생성 없이 본문과 생성 시각을 돌려준다', async () => {
            mockPeek.mockResolvedValue({ briefing, generatedAt: '2025-01-01' });

            await expect(
                generateMacroBriefing(undefined, option, true)
            ).resolves.toEqual({
                briefing: {
                    status: 'cached',
                    briefing,
                    generatedAt: '2025-01-01',
                },
            });
            // 생성 경로와 같은 시장 기대 옵션이어야 같은 키를 읽는다.
            expect(mockPeek).toHaveBeenCalledWith(SNAPSHOT, undefined, option);
            expect(mockSeed).not.toHaveBeenCalled();
            expect(mockSubmit).not.toHaveBeenCalled();
        });

        it.each([
            ['미스', null],
            ['생성 시각 없는 옛 항목', { briefing, generatedAt: null }],
        ])('%s이면 프리웜 seed를 돌려준다', async (_label, entry) => {
            const seeded = { summary: 'seed' } as never;
            mockPeek.mockResolvedValue(entry);
            mockSeed.mockResolvedValue({
                briefing: seeded,
                generatedAt: '2025-01-02',
            });

            await expect(
                generateMacroBriefing(undefined, option, true)
            ).resolves.toEqual({
                briefing: {
                    status: 'cached',
                    briefing: seeded,
                    generatedAt: '2025-01-02',
                },
            });
            expect(mockSubmit).not.toHaveBeenCalled();
        });

        it.each([
            ['없', null],
            ['시각을 모르', { briefing, generatedAt: null }],
        ])(
            '캐시 미스에 seed도 %s면 일반 경로로 한 번 만든다',
            async (_l, seed) => {
                const generated = {
                    status: 'done',
                    briefing,
                    generatedAt: '2025-01-03',
                } as const;
                mockPeek.mockResolvedValue(null);
                mockSeed.mockResolvedValue(seed);
                mockSubmit.mockResolvedValue(generated);

                await expect(
                    generateMacroBriefing(undefined, option, true)
                ).resolves.toEqual({ briefing: generated });
                expect(mockSubmit).toHaveBeenCalledTimes(1);
            }
        );
    });

    it('내부 throw는 server_error + 에러 로깅', async () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        mockGetSnapshot.mockRejectedValue(new Error('redis down'));
        const result = await generateMacroBriefing(undefined, {});
        expect(result).toEqual({ ok: false, error: 'server_error' });
        expect(spy).toHaveBeenCalledWith(
            '[generateMacroBriefing] failed:',
            expect.any(Error)
        );
        spy.mockRestore();
    });
});
