import { describe, expect, it } from 'vitest';
import { AI_SITE_URL, aiAskUrl } from '../aiHost';

describe('aiAskUrl', () => {
    it('질문이 없으면 로케일 홈이다', () => {
        expect(aiAskUrl('/en')).toBe(`${AI_SITE_URL}/en`);
    });

    it('질문은 ?q=로 실리고 자동 전송 표시는 없다', () => {
        expect(aiAskUrl('/', '안녕 AAPL')).toBe(
            `${AI_SITE_URL}/?q=${encodeURIComponent('안녕 AAPL')}`
        );
    });

    it('sendOnArrival이면 ask=1이 붙는다', () => {
        expect(aiAskUrl('/', '질문', { sendOnArrival: true })).toBe(
            `${AI_SITE_URL}/?q=${encodeURIComponent('질문')}&ask=1`
        );
    });

    it('sendOnArrival: false는 붙이지 않는다', () => {
        expect(aiAskUrl('/', '질문', { sendOnArrival: false })).not.toContain(
            'ask=1'
        );
    });

    it('질문 없이 sendOnArrival만 주면 보낼 것이 없어 홈 그대로다', () => {
        expect(aiAskUrl('/', undefined, { sendOnArrival: true })).toBe(
            `${AI_SITE_URL}/`
        );
    });
});
