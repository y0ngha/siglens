import { describe, expect, it } from 'vitest';
import { LOCKED_PRICE_TEXT } from '@/shared/lib/lockedPriceText';
import { hidesPriceSentences } from '../../utils/hidesPriceSentences';
import type { PanelSkillResults } from '../../utils/panelSkillResults';

const LOCKED = `지지는 ${LOCKED_PRICE_TEXT}달러예요.`;
const OPEN = '추세는 중립이에요.';

// 이 함수가 읽는 필드만 채운다.
const results = (
    pattern: string,
    strategy: { summary: string; cycle?: unknown }
): PanelSkillResults =>
    ({
        detectedPatterns: [{ summary: pattern }],
        strategies: [strategy],
        indicatorResults: [],
    }) as unknown as PanelSkillResults;

describe('hidesPriceSentences', () => {
    it.each([
        ['요약', LOCKED, results(OPEN, { summary: OPEN })],
        ['패턴 카드', OPEN, results(LOCKED, { summary: OPEN })],
        ['전략 카드', OPEN, results(OPEN, { summary: LOCKED })],
    ])('%s에 가린 가격이 있으면 참이다', (_label, summary, given) => {
        expect(hidesPriceSentences(summary, given)).toBe(true);
    });

    it('어디에도 없으면 거짓이다', () => {
        expect(
            hidesPriceSentences(OPEN, results(OPEN, { summary: OPEN }))
        ).toBe(false);
    });

    it('설명 대신 대순환 읽기를 그리는 카드는 세지 않는다', () => {
        expect(
            hidesPriceSentences(
                OPEN,
                results(OPEN, { summary: LOCKED, cycle: { stage: 1 } })
            )
        ).toBe(false);
    });
});
