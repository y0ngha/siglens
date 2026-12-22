import { describe, expect, it } from 'vitest';
import { splitConclusion } from '../../utils/splitConclusion';

describe('splitConclusion', () => {
    it('빈 줄로 나뉜 세 단락에 판단, 근거, 조건을 순서대로 붙인다', () => {
        expect(
            splitConclusion(
                '중립이에요.\n\n차트와 뉴스가 엇갈려요.\n\n200을 넘으면 바뀌어요.'
            )
        ).toEqual([
            { id: 'verdict', text: '중립이에요.' },
            { id: 'evidence', text: '차트와 뉴스가 엇갈려요.' },
            { id: 'change', text: '200을 넘으면 바뀌어요.' },
        ]);
    });

    it.each([
        ['한 단락', '중립이에요.'],
        ['두 단락', '중립이에요.\n\n엇갈려요.'],
        ['네 단락', '가\n\n나\n\n다\n\n라'],
        ['줄바꿈 하나로만 나뉜 글', '가\n나\n다'],
        ['빈 글', ''],
    ])('%s은 나누지 않는다', (_label, text) => {
        expect(splitConclusion(text)).toBeNull();
    });
});
