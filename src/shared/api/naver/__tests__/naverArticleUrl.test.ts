import { describe, expect, it } from 'vitest';
import { isNaverArticleUrl } from '../naverArticleUrl';

describe('isNaverArticleUrl', () => {
    describe('본문을 읽을 수 있는 네이버 기사 페이지', () => {
        it('mnews 경로와 옛 article 경로를 받는다', () => {
            expect(
                isNaverArticleUrl(
                    'https://n.news.naver.com/mnews/article/055/0001234567?sid=101'
                )
            ).toBe(true);
            expect(
                isNaverArticleUrl(
                    'https://n.news.naver.com/article/001/0012345678'
                )
            ).toBe(true);
        });
    });

    describe('그 밖의 주소', () => {
        it('다른 호스트, http, 다른 경로, 깨진 주소, 빈 값은 받지 않는다', () => {
            expect(
                isNaverArticleUrl(
                    'https://m.sports.naver.com/article/001/0012345678'
                )
            ).toBe(false);
            expect(
                isNaverArticleUrl(
                    'http://n.news.naver.com/mnews/article/055/0001234567'
                )
            ).toBe(false);
            expect(
                isNaverArticleUrl('https://n.news.naver.com/main/home')
            ).toBe(false);
            expect(
                isNaverArticleUrl(
                    'https://n.news.naver.com.evil.example/mnews/article/1/2'
                )
            ).toBe(false);
            expect(isNaverArticleUrl('not a url')).toBe(false);
            expect(isNaverArticleUrl(undefined)).toBe(false);
        });
    });
});
