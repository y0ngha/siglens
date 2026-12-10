import { describe, expect, it } from 'vitest';
import { FIXTURE_NARRATIVE } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import { buildArticleDescription } from '../lib/articleDescription';

const FALLBACK = '12월 9일 미국 증시 마감 시세표입니다.';

describe('buildArticleDescription', () => {
    it('요약이 160자 안이면 문장 그대로다', () => {
        expect(
            buildArticleDescription(FIXTURE_NARRATIVE.summary, FALLBACK)
        ).toBe(FIXTURE_NARRATIVE.summary);
    });

    it('160자를 넘으면 문장 단위로만 담는다(문장 중간에서 끊지 않는다)', () => {
        const sentence = '지수는 큰 변동 없이 마감했어요.';
        const summary = Array.from({ length: 12 }, () => sentence).join(' ');
        const description = buildArticleDescription(summary, FALLBACK);

        expect([...description].length).toBeLessThanOrEqual(160);
        expect(description.endsWith('어요.')).toBe(true);
        expect(description.length % (sentence.length + 1)).toBe(
            sentence.length
        );
    });

    it('줄바꿈은 공백 한 칸으로 합친다(설명은 한 줄이다)', () => {
        const description = buildArticleDescription(
            '대형주는 보합권에서 마감했고 소형주가 강했어요.\n근원 물가 발표 뒤에도 지수 변동은 크지 않았어요.',
            FALLBACK
        );

        expect(description).not.toContain('\n');
    });

    it('첫 문장이 예산보다 길어도 문장 경계나 어절 경계에서 줄이고 160자를 넘지 않는다', () => {
        const long = `${'지수와 섹터가 함께 움직였다는 소식이 이어졌어요 '.repeat(8)}끝이에요.`;
        const description = buildArticleDescription(long, FALLBACK);

        expect([...description].length).toBeLessThanOrEqual(160);
    });

    it('요약이 없거나(표만 있는 글) 40자보다 짧으면 고정 문구다', () => {
        expect(buildArticleDescription(null, FALLBACK)).toBe(FALLBACK);
        expect(buildArticleDescription('짧은 요약이에요.', FALLBACK)).toBe(
            FALLBACK
        );
    });
});
