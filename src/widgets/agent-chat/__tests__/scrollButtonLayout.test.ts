import { describe, expect, it } from 'vitest';
import {
    SCROLL_BUTTON_BOTTOM_PX,
    SCROLL_BUTTON_CLASS,
    SCROLL_BUTTON_SIZE_PX,
    SCROLL_BUTTON_ZONE_CLASS,
    SCROLL_BUTTON_ZONE_PX,
} from '../scrollButtonLayout';

describe('scrollButtonLayout', () => {
    it('버튼 띠는 아래 여백과 버튼 높이보다 높다', () => {
        expect(SCROLL_BUTTON_ZONE_PX).toBeGreaterThan(
            SCROLL_BUTTON_BOTTOM_PX + SCROLL_BUTTON_SIZE_PX
        );
        expect(SCROLL_BUTTON_ZONE_PX).toBe(68);
    });

    it('버튼 클래스가 px 상수와 같은 크기를 쓴다(Tailwind 간격 1단위 = 4px)', () => {
        const bottom = /\bbottom-(\d+)\b/.exec(SCROLL_BUTTON_CLASS)?.[1];
        const size = /\bsize-(\d+)\b/.exec(SCROLL_BUTTON_CLASS)?.[1];
        expect(Number(bottom) * 4).toBe(SCROLL_BUTTON_BOTTOM_PX);
        expect(Number(size) * 4).toBe(SCROLL_BUTTON_SIZE_PX);
    });

    it('버튼 띠 클래스가 띠 높이 상수와 같다', () => {
        const bottom = /^bottom-(\d+)$/.exec(SCROLL_BUTTON_ZONE_CLASS)?.[1];
        expect(Number(bottom) * 4).toBe(SCROLL_BUTTON_ZONE_PX);
    });
});
