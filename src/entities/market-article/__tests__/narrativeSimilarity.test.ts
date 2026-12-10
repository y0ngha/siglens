import { describe, expect, it } from 'vitest';
import {
    NARRATIVE_SIMILARITY_THRESHOLD,
    SHINGLE_SIZE,
    maxSimilarityToRecent,
    narrativeSimilarity,
    narrativeText,
} from '../lib/narrativeSimilarity';
import type { MarketArticleNarrative } from '../model';
import { FIXTURE_NARRATIVE } from './fixtures/usCloseSnapshot';

/** 수치만 바꾸고 틀을 그대로 쓴 글(템플릿 글)과, 같은 장르지만 내용이 다른 글. */
const MONDAY = `9일 미국 증시는 대형주가 0.03% 오르며 보합권에서 마감했어요. 나스닥은 0.16% 올랐고 러셀 2000은 0.78% 올랐어요.
로이터는 근원 물가가 예상보다 0.02%포인트 높게 나왔지만 시장 반응은 제한적이었다고 보도했어요. 기술 섹터가 0.45% 올랐어요.`;
const TUESDAY_TEMPLATE = `10일 미국 증시는 대형주가 0.41% 오르며 보합권에서 마감했어요. 나스닥은 0.87% 올랐고 러셀 2000은 1.12% 올랐어요.
로이터는 근원 물가가 예상보다 0.05%포인트 높게 나왔지만 시장 반응은 제한적이었다고 보도했어요. 기술 섹터가 0.93% 올랐어요.`;
const WEDNESDAY_DIFFERENT = `연준 위원의 발언이 이어지면서 국채 금리가 하루 만에 떨어졌고, 달러는 약세로 돌아섰어요.
에너지 기업들은 유가 급락에 밀려 약세였고, 항공주는 연료비 부담이 줄어든다는 기대에 올랐어요. 다음 거래일에는 소매 판매가 발표돼요.`;

describe('narrativeText', () => {
    it('요약과 모든 단락 본문을 이어 붙인다', () => {
        const text = narrativeText(FIXTURE_NARRATIVE);
        expect(text).toContain(FIXTURE_NARRATIVE.summary);
        for (const paragraph of FIXTURE_NARRATIVE.paragraphs)
            expect(text).toContain(paragraph.body);
    });

    it('단락이 없으면 요약만이다', () => {
        const narrative: MarketArticleNarrative = {
            summary: '요약만 있어요.',
            paragraphs: [],
        };
        expect(narrativeText(narrative)).toBe('요약만 있어요.');
    });
});

describe('narrativeSimilarity', () => {
    it('같은 글은 1이다', () => {
        expect(narrativeSimilarity(MONDAY, MONDAY)).toBe(1);
    });

    it('수치만 바꾼 틀 글은 임계값 이상이다(숫자를 지우고 비교한다)', () => {
        const similarity = narrativeSimilarity(MONDAY, TUESDAY_TEMPLATE);
        expect(similarity).toBeGreaterThanOrEqual(
            NARRATIVE_SIMILARITY_THRESHOLD
        );
    });

    it('같은 장르라도 내용이 다른 글은 임계값보다 한참 낮다', () => {
        const similarity = narrativeSimilarity(MONDAY, WEDNESDAY_DIFFERENT);
        expect(similarity).toBeLessThan(NARRATIVE_SIMILARITY_THRESHOLD / 2);
    });

    it('대칭이다', () => {
        expect(narrativeSimilarity(MONDAY, WEDNESDAY_DIFFERENT)).toBe(
            narrativeSimilarity(WEDNESDAY_DIFFERENT, MONDAY)
        );
    });

    it('공백과 문장부호 차이는 무시한다', () => {
        expect(
            narrativeSimilarity(
                '미국 증시는 보합권에서 마감했어요.',
                '미국  증시는, 보합권에서\n마감했어요'
            )
        ).toBe(1);
    });

    it('5글자보다 짧아 비교할 수 없으면 0이다', () => {
        expect(SHINGLE_SIZE).toBe(5);
        expect(narrativeSimilarity('짧은글', MONDAY)).toBe(0);
        expect(narrativeSimilarity('', '')).toBe(0);
        expect(narrativeSimilarity('1234567890', '1234567890')).toBe(0);
    });

    it('정확히 5글자인 글도 비교 단위 하나로 센다', () => {
        expect(narrativeSimilarity('가나다라마', '가나다라마')).toBe(1);
        expect(narrativeSimilarity('가나다라마', '가나다라바')).toBe(0);
    });
});

describe('maxSimilarityToRecent', () => {
    it('직전 글이 없으면 null이다', () => {
        expect(maxSimilarityToRecent(MONDAY, [])).toBeNull();
    });

    it('직전 글들 중 가장 닮은 것의 유사도를 돌려준다', () => {
        const max = maxSimilarityToRecent(TUESDAY_TEMPLATE, [
            WEDNESDAY_DIFFERENT,
            MONDAY,
        ]);
        expect(max).toBe(narrativeSimilarity(TUESDAY_TEMPLATE, MONDAY));
        expect(max).toBeGreaterThan(
            narrativeSimilarity(TUESDAY_TEMPLATE, WEDNESDAY_DIFFERENT)
        );
    });
});
