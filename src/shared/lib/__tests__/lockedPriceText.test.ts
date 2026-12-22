import { describe, expect, it } from 'vitest';
import { LOCKED_PRICE_TEXT, withoutLockedPrices } from '../lockedPriceText';

const X = LOCKED_PRICE_TEXT;

describe('withoutLockedPrices', () => {
    it('가린 가격이 없으면 받은 글을 그대로 돌려준다', () => {
        const text = '**추세**\n\n\n종가 342.01달러예요.  ';

        expect(withoutLockedPrices(text)).toEqual({ text, hidden: 0 });
    });

    it('가린 가격을 말하는 문장만 빼고 소수점에서는 끊지 않는다', () => {
        const text = `종가 342.01달러는 EMA20 위에 있어요. 가까운 저항은 ${X}달러, ${X}달러예요. 거래량은 0.76배예요.`;

        expect(withoutLockedPrices(text)).toEqual({
            text: '종가 342.01달러는 EMA20 위에 있어요. 거래량은 0.76배예요.',
            hidden: 1,
        });
    });

    it('라벨은 남은 문장 앞에 두고, 남은 문장이 없으면 줄째 뺀다', () => {
        const text = [
            `**파동 진행**: 저점 ${X}원까지 내려왔어요. 카운트는 확정할 수 없어요.`,
            '',
            `**무효화 가격**: ${X}원이에요.`,
            '',
            '- **절단 여부**: 감지 없음.',
            `- **목표**: ${X}원`,
        ].join('\n');

        expect(withoutLockedPrices(text)).toEqual({
            text: '**파동 진행**: 카운트는 확정할 수 없어요.\n\n- **절단 여부**: 감지 없음.',
            hidden: 3,
        });
    });

    it('아래 글이 모두 빠진 제목은 빼고, 하나라도 남은 제목은 둔다', () => {
        const text = [
            '**추세와 위치**',
            '',
            `일봉 추세는 중립이에요. 고점 ${X}달러에서 5% 아래예요.`,
            '',
            '**지지와 저항**',
            '',
            `가까운 저항은 ${X}달러예요. 가까운 지지는 ${X}달러예요.`,
            '',
            '## 위험',
            '',
            '변동성은 보통이에요.',
        ].join('\n');

        expect(withoutLockedPrices(text)).toEqual({
            text: '**추세와 위치**\n\n일봉 추세는 중립이에요.\n\n## 위험\n\n변동성은 보통이에요.',
            hidden: 3,
        });
    });

    it.each([
        [
            '라벨 아래 목록이 모두 빠지면 라벨도 뺀다',
            `**목표**:\n- 첫 목표는 ${X}원\n- 다음은 ${X}원\n\n거래량은 적어요.`,
            '거래량은 적어요.',
            2,
        ],
        [
            '라벨 아래 목록이 하나라도 남으면 라벨을 둔다',
            `**목표**:\n- 첫 목표는 ${X}원\n- 추세는 약해요`,
            '**목표**:\n\n- 추세는 약해요',
            1,
        ],
        [
            '빈 줄을 두고 이어진 목록이 모두 빠져도 라벨을 뺀다',
            `**목표**:\n\n- 첫 목표는 ${X}원\n\n거래량은 적어요.`,
            '거래량은 적어요.',
            1,
        ],
        [
            '빈 줄 없이 다음 라벨이 이어져도 빈 라벨을 뺀다',
            `**목표**:\n- ${X}원\n**손절**:\n- 감지 없음`,
            '**손절**:\n- 감지 없음',
            1,
        ],
        [
            '빈 줄 없이 다음 제목이 이어져도 빈 라벨을 뺀다',
            `**목표**:\n- ${X}원\n## 위험\n보통이에요.`,
            '## 위험\n보통이에요.',
            1,
        ],
        [
            '하위 제목까지 모두 빠진 상위 제목도 뺀다',
            `## 지지\n\n### 세부\n\n지지는 ${X}원이에요.\n\n## 위험\n\n보통이에요.`,
            '## 위험\n\n보통이에요.',
            1,
        ],
        [
            '하위 제목 하나만 비면 상위 제목은 둔다',
            `## 가격\n\n### 지지\n\n${X}원이에요.\n\n### 흐름\n\n약해요.`,
            '## 가격\n\n### 흐름\n\n약해요.',
            1,
        ],
    ])('%s', (_label, text, expected, hidden) => {
        expect(withoutLockedPrices(text)).toEqual({ text: expected, hidden });
    });

    it('라벨에 가린 가격이 있으면 그 줄을 모두 뺀다', () => {
        expect(
            withoutLockedPrices(
                `**${X}달러 지지**: 여러 번 멈춘 자리예요.\n거래량은 적어요.`
            )
        ).toEqual({ text: '거래량은 적어요.', hidden: 1 });
    });

    it.each([
        [
            '전각 마침표 뒤에 공백이 없어도 문장을 나눈다',
            `日足は中立です。支持線は${X}ドルです。出来高は少なめです。`,
            '日足は中立です。出来高は少なめです。',
        ],
        [
            '영어 약어의 마침표에서 문장을 끊지 않는다',
            `Trend is neutral. It trades at 342.01 vs. ${X} resistance. Volume is thin.`,
            'Trend is neutral. Volume is thin.',
        ],
        [
            '마침표 뒤에 소문자가 이어지면 문장이 끝나지 않은 것으로 본다',
            `Volume is thin. It trades below the 20-day avg. price of ${X} and the 50 D.M.A. near 340. Trend is flat.`,
            'Volume is thin. Trend is flat.',
        ],
        [
            '여러 문장을 감싼 굵은 글씨의 한쪽이 빠지면 표시를 뗀다',
            `**추세는 약해요. 저항은 ${X}원이에요.** 거래량은 적어요.`,
            '추세는 약해요. 거래량은 적어요.',
        ],
        [
            '남은 문장 안에서 짝이 맞는 굵은 글씨는 그대로 둔다',
            `**추세**는 약해요. 저항은 ${X}원이에요.`,
            '**추세**는 약해요.',
        ],
        [
            '마침표 뒤의 닫는 부호까지 한 문장으로 본다',
            `**저항은 ${X}달러예요.** 흐름은 약해요.`,
            '흐름은 약해요.',
        ],
    ])('%s', (_label, text, expected) => {
        expect(withoutLockedPrices(text)).toEqual({
            text: expected,
            hidden: 1,
        });
    });

    it('모든 문장이 가린 가격을 말하면 빈 글이다', () => {
        expect(withoutLockedPrices(`지지선은 ${X}달러`)).toEqual({
            text: '',
            hidden: 1,
        });
    });
});
