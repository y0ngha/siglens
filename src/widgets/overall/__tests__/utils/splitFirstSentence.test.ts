import { splitFirstSentence } from '@/widgets/overall/utils/splitFirstSentence';

describe('splitFirstSentence', () => {
    it('첫 문장과 나머지로 나눈다', () => {
        expect(
            splitFirstSentence(
                '약세가 이어지고 있어요. 다만 반등 신호도 보여요.'
            )
        ).toEqual({
            first: '약세가 이어지고 있어요.',
            rest: '다만 반등 신호도 보여요.',
        });
    });

    it('소수점에서는 자르지 않는다', () => {
        expect(
            splitFirstSentence('주가는 150.57달러로 20일선 아래예요. 그다음.')
                ?.first
        ).toBe('주가는 150.57달러로 20일선 아래예요.');
    });

    it('마크다운 강조·목록·제목 기호를 떼고 줄을 이어 붙인다', () => {
        expect(
            splitFirstSentence('## **약세** 흐름이에요.\n- 두 번째.')
        ).toEqual({ first: '약세 흐름이에요.', rest: '두 번째.' });
    });

    it('일본어·중국어 마침표는 띄어 쓰지 않아도 끝이다', () => {
        expect(
            splitFirstSentence('弱気が続いています。ただし反発も。')
        ).toEqual({ first: '弱気が続いています。', rest: 'ただし反発も。' });
    });

    it('마침표가 없으면 전체가 첫 문장이다', () => {
        expect(splitFirstSentence('결론만 있는 줄')).toEqual({
            first: '결론만 있는 줄',
            rest: '',
        });
    });

    it('비었으면 null이다', () => {
        expect(splitFirstSentence('')).toBeNull();
        expect(splitFirstSentence('  \n **** ')).toBeNull();
    });

    it.each([
        [
            'Apple Inc. 주가는 오르고 있어요. 둘째.',
            'Apple Inc. 주가는 오르고 있어요.',
        ],
        ['NVIDIA Corp. 실적이 좋아요. 둘째.', 'NVIDIA Corp. 실적이 좋아요.'],
        ['U.S. 시장 전체가 약세예요. 둘째.', 'U.S. 시장 전체가 약세예요.'],
        ['금리 vs. 실적 싸움이에요. 둘째.', '금리 vs. 실적 싸움이에요.'],
        ['J. P. Morgan 의견이에요. 둘째.', 'J. P. Morgan 의견이에요.'],
        ['예를 들어 e.g. 반도체예요. 둘째.', '예를 들어 e.g. 반도체예요.'],
    ])('약어·이니셜에서는 자르지 않는다: %s', (text, first) => {
        expect(splitFirstSentence(text)?.first).toBe(first);
    });

    it('줄 머리 번호 목록 기호(1.)는 문장 끝이 아니다', () => {
        expect(splitFirstSentence('1. 약세 흐름이에요. 2. 둘째.')).toEqual({
            first: '약세 흐름이에요.',
            rest: '2. 둘째.',
        });
    });
});
