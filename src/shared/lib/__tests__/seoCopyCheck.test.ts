import { describe, expect, it } from 'vitest';
import {
    DESCRIPTION_MAX_CHARS,
    DESCRIPTION_MIN_CHARS,
    TITLE_MAX_CHARS,
    TITLE_MIN_CHARS,
    copyLengthReasons,
    isTooSimilar,
    seoCopyCheck,
} from '../seoCopyCheck';
import { NARRATIVE_SIMILARITY_THRESHOLD } from '../textSimilarity';

const TITLE = '가'.repeat(TITLE_MIN_CHARS);
const DESCRIPTION = '나'.repeat(DESCRIPTION_MIN_CHARS);

describe('copyLengthReasons', () => {
    it('범위 안이면 이유가 없다(양 끝 포함)', () => {
        expect([
            copyLengthReasons(TITLE, DESCRIPTION),
            copyLengthReasons(
                '가'.repeat(TITLE_MAX_CHARS),
                '나'.repeat(DESCRIPTION_MAX_CHARS)
            ),
        ]).toEqual([[], []]);
    });

    it('제목이 짧거나 길면 title_length', () => {
        expect([
            copyLengthReasons('가'.repeat(TITLE_MIN_CHARS - 1), DESCRIPTION),
            copyLengthReasons('가'.repeat(TITLE_MAX_CHARS + 1), DESCRIPTION),
        ]).toEqual([['title_length'], ['title_length']]);
    });

    it('설명이 짧거나 길거나 없으면 description_length', () => {
        expect([
            copyLengthReasons(TITLE, '나'.repeat(DESCRIPTION_MIN_CHARS - 1)),
            copyLengthReasons(TITLE, '나'.repeat(DESCRIPTION_MAX_CHARS + 1)),
            copyLengthReasons(TITLE, null),
        ]).toEqual([
            ['description_length'],
            ['description_length'],
            ['description_length'],
        ]);
    });

    it('앞뒤 공백은 세지 않는다', () => {
        expect(
            copyLengthReasons(
                `  ${'가'.repeat(TITLE_MIN_CHARS - 1)}  `,
                DESCRIPTION
            )
        ).toEqual(['title_length']);
    });

    it('종류마다 다른 범위를 넘길 수 있다', () => {
        expect(
            copyLengthReasons('가'.repeat(8), DESCRIPTION, {
                title: { min: 8, max: 80 },
            })
        ).toEqual([]);
    });
});

describe('isTooSimilar', () => {
    it('임계값 이상만 닮은 것으로 본다', () => {
        expect([
            isTooSimilar(null),
            isTooSimilar(NARRATIVE_SIMILARITY_THRESHOLD - 0.01),
            isTooSimilar(NARRATIVE_SIMILARITY_THRESHOLD),
        ]).toEqual([false, false, true]);
    });
});

describe('seoCopyCheck', () => {
    it('길이가 맞고 닮지 않았으면 색인 대상이다', () => {
        expect(
            seoCopyCheck({
                title: TITLE,
                description: DESCRIPTION,
                similarity: 0.1,
            })
        ).toEqual({ indexable: true, reasons: [], similarity: 0.1 });
    });

    it('걸린 이유를 모두 모으고 유사도를 그대로 돌려준다', () => {
        expect(
            seoCopyCheck({
                title: '짧음',
                description: null,
                similarity: 0.9,
            })
        ).toEqual({
            indexable: false,
            reasons: ['title_length', 'description_length', 'too_similar'],
            similarity: 0.9,
        });
    });
});
