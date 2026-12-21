import { describe, expect, it } from 'vitest';
import { AI_SITE_URL, aiAskUrl } from '../aiHost';

describe('aiAskUrl', () => {
    it('질문이 없으면 로케일 홈 주소만 낸다', () => {
        expect(aiAskUrl('/en')).toBe(`${AI_SITE_URL}/en`);
    });

    it('기본은 입력창에 채우기만 한다(ask 없음)', () => {
        const url = new URL(aiAskUrl('/', '애플 지금 어때?'));
        expect(url.searchParams.get('q')).toBe('애플 지금 어때?');
        expect(url.searchParams.has('ask')).toBe(false);
    });

    it('sendOnArrival이면 ask=1을 붙인다', () => {
        const url = new URL(
            aiAskUrl('/', '애플 지금 어때?', { sendOnArrival: true })
        );
        expect(url.searchParams.get('q')).toBe('애플 지금 어때?');
        expect(url.searchParams.get('ask')).toBe('1');
    });

    it('질문 없이 sendOnArrival만 주면 보낼 것이 없어 ask도 붙이지 않는다', () => {
        expect(aiAskUrl('/', undefined, { sendOnArrival: true })).toBe(
            `${AI_SITE_URL}/`
        );
    });
});
