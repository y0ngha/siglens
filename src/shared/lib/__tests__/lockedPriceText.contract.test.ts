import {
    filterAnalysisResult,
    type AnalysisResponse,
} from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import fixture from '@e2e/fixtures/analysis.json';
import { LOCKED_PRICE_TEXT, withoutLockedPrices } from '../lockedPriceText';

const technical = fixture.technical as AnalysisResponse;

/** `LOCKED_PRICE_TEXT`는 core가 공개하지 않는 값을 옮겨 적은 것이다. core를 올렸을 때 어긋나면 여기서 실패한다. */
describe('core가 가린 가격과 siglens가 읽는 표시', () => {
    it('비회원 글에서 지지선 가격이 같은 표시로 바뀌고, 그 문장이 빠진다', () => {
        const summary =
            filterAnalysisResult(technical, 'free').result.summary ?? '';

        expect(summary).toContain(`지지선은 ${LOCKED_PRICE_TEXT}달러예요.`);
        expect(withoutLockedPrices(summary)).toEqual({
            text: technical.summary.replace(
                ' 가까운 지지선은 190달러예요.',
                ''
            ),
            hidden: 1,
        });
    });

    it('회원 글은 그대로다', () => {
        expect(filterAnalysisResult(technical, 'member').result.summary).toBe(
            technical.summary
        );
    });
});
