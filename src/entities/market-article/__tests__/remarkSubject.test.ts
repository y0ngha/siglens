import { describe, expect, it } from 'vitest';
import { US_FIXED_SPEAKERS } from '../lib/remarkSpeakers';
import {
    isInsideQuote,
    isSpeakerSubject,
    leadSentence,
    mentionsSpeaker,
} from '../lib/remarkSubject';

const TRUMP = US_FIXED_SPEAKERS[0];
const WARSH = US_FIXED_SPEAKERS[1];

/** `|`로 위치를 표시한 문자열에서 `|`를 빼고 그 자리의 인덱스를 돌려준다. */
function at(marked: string): [string, number] {
    const index = marked.indexOf('|');
    return [marked.replace('|', ''), index];
}

describe('isInsideQuote', () => {
    it.each([
        ['say “|Warsh” x', true],
        ['say “Warsh” |x', false],
        ['say ‘|Warsh’ x', true],
        ['say ‘Warsh’ |x', false],
        ['say 「|Warsh」 x', true],
        ['say 「Warsh」 |x', false],
        ['say "|Warsh" x', true],
        ['say "Warsh" |x', false],
        ["say '|Warsh' x", true],
        ["say 'Warsh' |x", false],
        ["'|Warsh' x", true],
        ['”| “Warsh', false],
        ['” “|Warsh', true],
        ['“a” “b” |x', false],
    ])('%s -> %s', (marked, expected) => {
        const [text, index] = at(marked);

        expect(isInsideQuote(text, index)).toBe(expected);
    });

    it('소유격·축약의 어포스트로피는 따옴표가 아니다', () => {
        for (const marked of [
            "Fed's |Warsh",
            "Powell doesn't say |Warsh",
            'Fed’s |Warsh',
            "(' |x",
        ]) {
            const [text, index] = at(marked);
            expect(isInsideQuote(text, index)).toBe(false);
        }
    });

    it('따옴표 안의 어포스트로피는 따옴표를 닫지 않는다', () => {
        expect(
            isInsideQuote("say 'Fed's |Warsh' x", "say 'Fed's ".length)
        ).toBe(true);
        expect(isInsideQuote('say ‘Fed’s Warsh’ x', 'say ‘Fed’s '.length)).toBe(
            true
        );
        expect(isInsideQuote("say 'doesn't |x", "say 'doesn't ".length)).toBe(
            true
        );
    });

    it('여는 작은따옴표는 공백·여는 괄호·말줄임표 뒤에 오고 뒤에 글자가 따른다', () => {
        expect(isInsideQuote("a (' x", 5)).toBe(false);
        expect(isInsideQuote("a ('b x", 7)).toBe(true);
        expect(isInsideQuote("a…'b x", 6)).toBe(true);
        expect(isInsideQuote("a['b x", 6)).toBe(true);
        // 끝에 놓인 `'`는 열 것이 없다.
        expect(isInsideQuote("Trump '", 7)).toBe(false);
        // 닫는 `'`가 글 끝이어도 닫는다.
        expect(isInsideQuote("'a'", 3)).toBe(false);
    });

    it('찾는 위치의 글자 자신은 세지 않는다', () => {
        expect(isInsideQuote('say "Warsh"', 4)).toBe(false);
        expect(isInsideQuote("say 'Warsh'", 4)).toBe(false);
    });
});

describe('leadSentence', () => {
    it('첫 문장 끝(마침표 뒤 공백이나 글 끝)까지다', () => {
        expect(leadSentence('코스피가 4.9% 급락했어요. 둘째 문장이에요.')).toBe(
            '코스피가 4.9% 급락했어요.'
        );
        expect(leadSentence('끝이 없는 문장')).toBe('끝이 없는 문장');
        expect(leadSentence('하나뿐이에요.')).toBe('하나뿐이에요.');
        expect(leadSentence('정말요? 네!')).toBe('정말요?');
    });

    it('소수점의 점은 문장 끝이 아니다', () => {
        expect(leadSentence('0.25%포인트 올렸어요 그리고 계속')).toBe(
            '0.25%포인트 올렸어요 그리고 계속'
        );
    });
});

describe('mentionsSpeaker', () => {
    it('이름이 있으면 주어인지 묻지 않고 참이다', () => {
        expect(mentionsSpeaker(WARSH, "Trump says Warsh won't")).toBe(true);
        expect(mentionsSpeaker(WARSH, 'Powell says rates stay')).toBe(false);
        expect(mentionsSpeaker(WARSH, '')).toBe(false);
    });
});

describe('isSpeakerSubject', () => {
    it.each([
        ['Trump says tariffs will rise', true],
        ['Trump SLAMS Fed: ‘no courage’', true],
        ['Trump: markets are rigged', true],
        ['Trump "markets are rigged"', true],
        ["Trump 'markets are rigged'", true],
        ['트럼프는 관세를 올린다고 했어요', true],
        ['트럼프 대통령이 관세를 올린다고 했어요', true],
        ['트럼프 "관세 올린다"', true],
        ['트럼프, 관세 인상 예고', true],
        ['미국 트럼프, 관세 인상 예고', true],
        ['연준 트럼프, 관세 인상 예고', true],
        ['시장 급락…트럼프, 관세 인상 예고', false],
        ["Trump's tariffs hit stocks", false],
        ['Tariffs hit stocks, Trump says', true],
        ['Trump Media shares fall', false],
        ['Powell says Trump is wrong about rates', false],
        ["Trump says Warsh 'is ok'", true],
        ['trump', false],
    ])('트럼프: %s -> %s', (title, expected) => {
        expect(isSpeakerSubject(TRUMP, title)).toBe(expected);
    });

    it.each([
        ['Fed Chair Warsh says rates stay high', true],
        ['Fed Hikes as Warsh Signals Changes', true],
        ['Trump says Warsh will not cut', false],
        ['Trump says: Warsh will not cut', false],
        ['Economists split after Warsh press conference', false],
        ['Economists split following Warsh press conference', false],
        ['Markets rise ahead of Warsh remarks', false],
        ['Rates stay high, Warsh says', true],
        ['After the dots, Warsh says rates stay high', true],
        ['After the dots; Warsh says rates stay high', true],
        ['After Warsh speaks, markets rally', false],
        ["Fed's Warsh doesn't want to take on his Board, Trump says", false],
        ["트럼프 '워시는 이사회를 상대하고 싶어 하지 않아'", false],
        ['워시 연준 의장은 금리를 올렸어요', true],
        ['워시 연준 의장 "물가가 먼저"', true],
        ['연준 워시 의장, 금리 인상 배경 설명', true],
        ['연준 워시 의장에게 쏠린 시선', false],
    ])('워시: %s -> %s', (title, expected) => {
        expect(isSpeakerSubject(WARSH, title)).toBe(expected);
    });
});
