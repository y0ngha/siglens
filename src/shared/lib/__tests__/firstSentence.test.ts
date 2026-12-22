import { firstSentence } from '@/shared/lib/firstSentence';

describe('firstSentence', () => {
    it.each([
        ['S&P 500이 0.8% 올랐어요. 나스닥도요.', 'S&P 500이 0.8% 올랐어요.'],
        ['U.S. stocks rose 0.8%. Tech led.', 'U.S. stocks rose 0.8%.'],
        ['Apple Inc. fell. Others rose.', 'Apple Inc. fell.'],
        ['Stocks rose! Tech led.', 'Stocks rose!'],
        ['株価は上昇しました。続きます。', '株価は上昇しました。'],
        ['끝 표시가 없는 글', '끝 표시가 없는 글'],
        ['  ', ''],
    ])('%s', (text, first) => {
        expect(firstSentence(text)).toBe(first);
    });
});
