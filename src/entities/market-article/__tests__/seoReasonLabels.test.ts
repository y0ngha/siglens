import { describe, expect, it } from 'vitest';
import {
    SEO_REASON_LABELS,
    seoReasonLabel,
} from '../templates/operator-mail/seoReasonLabels';

describe('seoReasonLabel', () => {
    it('코드를 한국어 이름으로 바꾼다', () => {
        expect(seoReasonLabel('too_similar')).toBe('직전 글과 너무 비슷함');
    });

    it('모르는 코드는 그대로 둔다', () => {
        expect(seoReasonLabel('future_reason')).toBe('future_reason');
    });

    it('이름에는 줄표와 가운뎃점을 쓰지 않는다(UW-6)', () => {
        expect(
            Object.values(SEO_REASON_LABELS).filter(label => /[—·]/.test(label))
        ).toEqual([]);
    });

    it('prototype 속성 이름도 코드로 취급한다', () => {
        expect(seoReasonLabel('toString')).toBe('toString');
    });
});
