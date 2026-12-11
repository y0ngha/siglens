const mocks = vi.hoisted(() => ({ loadGuideCatalog: vi.fn() }));
vi.mock('@/entities/guide/api', () => ({
    loadGuideCatalog: mocks.loadGuideCatalog,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendarRow } from '@/entities/market-article/model';
import { resolveRelatedGuides } from '../_lib/resolveRelatedGuides';

const row = (event: string, nameKo: string): CalendarRow => ({
    date: '2026-12-10T13:30:00.000Z',
    event,
    nameKo,
    impact: 'High',
    actual: null,
    estimate: null,
    previous: null,
    unit: null,
    interpretationKo: null,
});

const entry = (slug: string, title: string, category = 'macro') => ({
    slug,
    title,
    category,
});

describe('resolveRelatedGuides', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('이름이 맞는 해설 중 카탈로그에 있는 것만 지표 순서대로 돌려준다', async () => {
        mocks.loadGuideCatalog.mockResolvedValue({
            entries: [
                entry('fomc', 'FOMC와 기준금리'),
                entry('cpi', '소비자물가지수(CPI)'),
            ],
        });

        const result = await resolveRelatedGuides([
            row('Core CPI MoM', '근원 소비자물가지수'),
            row('Nonfarm Payrolls', '비농업 고용'),
            row('Fed Interest Rate Decision', '연준 금리 결정'),
        ]);

        // 비농업 고용 해설은 카탈로그에 없어 그리지 않는다.
        expect(result).toEqual([
            { slug: 'cpi', title: '소비자물가지수(CPI)' },
            { slug: 'fomc', title: 'FOMC와 기준금리' },
        ]);
    });

    it('macro 분류가 아닌 같은 slug의 글은 잇지 않는다', async () => {
        mocks.loadGuideCatalog.mockResolvedValue({
            entries: [entry('cpi', '다른 글', 'indicator')],
        });

        expect(
            await resolveRelatedGuides([row('CPI', '소비자물가지수')])
        ).toEqual([]);
    });

    it('맞는 지표가 없으면 카탈로그를 읽지 않는다', async () => {
        const result = await resolveRelatedGuides([
            row('Baker Hughes Oil Rig Count', '베이커휴즈 원유 시추공 수'),
        ]);

        expect(result).toEqual([]);
        expect(mocks.loadGuideCatalog).not.toHaveBeenCalled();
    });

    it('카탈로그를 읽지 못하면(null) 빈 배열이다', async () => {
        mocks.loadGuideCatalog.mockResolvedValue(null);

        expect(
            await resolveRelatedGuides([row('CPI', '소비자물가지수')])
        ).toEqual([]);
    });
});
