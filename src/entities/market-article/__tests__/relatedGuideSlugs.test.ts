import { describe, expect, it } from 'vitest';
import {
    ARTICLE_RELATED_GUIDE_LIMIT,
    guideSlugsForIndicators,
} from '../lib/relatedGuideSlugs';

describe('guideSlugsForIndicators', () => {
    it('지표 이름의 제목·별칭이 맞는 해설을 이름 순서대로 돌려준다', () => {
        expect(
            guideSlugsForIndicators([
                '근원 소비자물가지수(전월 대비)',
                'Nonfarm Payrolls',
                'FOMC 의사록',
            ])
        ).toEqual(['cpi', 'nonfarm-payrolls', 'fomc', 'dot-plot']);
    });

    it('새 주제도 이름과 캘린더 패턴으로 맞는다(신규 실업수당·소매판매·원유 재고)', () => {
        expect(
            guideSlugsForIndicators([
                '신규 실업수당 청구 건수',
                'Retail Sales MoM',
                'EIA Crude Oil Stocks Change',
            ])
        ).toEqual(['jobless-claims', 'retail-sales', 'crude-oil-inventories']);
    });

    it('영어 이벤트 이름도 별칭(대소문자 무시)으로 맞는다', () => {
        expect(guideSlugsForIndicators(['Core CPI MoM', 'core pce'])).toEqual([
            'cpi',
            'pce',
        ]);
    });

    it('이름이 비슷해 보여도 맞는 해설이 없으면 잇지 않는다', () => {
        expect(
            guideSlugsForIndicators(['소비자신뢰지수', '컨퍼런스보드 선행지수'])
        ).toEqual([]);
    });

    it('같은 해설은 한 번만 담고, 빈 이름과 null은 건너뛴다', () => {
        expect(
            guideSlugsForIndicators([
                'CPI',
                null,
                undefined,
                '',
                '소비자물가지수',
            ])
        ).toEqual(['cpi']);
    });

    it(`상한(${ARTICLE_RELATED_GUIDE_LIMIT}개)을 넘기지 않는다`, () => {
        expect(
            guideSlugsForIndicators([
                'CPI',
                'PPI',
                'PCE',
                'GDP',
                'JOLTS',
                'FOMC',
            ])
        ).toEqual(['cpi', 'ppi', 'pce', 'gdp']);
    });
});
