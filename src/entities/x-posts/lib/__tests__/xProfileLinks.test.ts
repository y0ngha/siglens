import { describe, expect, it } from 'vitest';
import {
    xProfileHandleOfUrl,
    xProfileHandlesInHtml,
    xProfileHandlesOfUrls,
} from '../xProfileLinks';

describe('xProfileHandleOfUrl', () => {
    it('프로필 주소에서 핸들을 얻는다', () => {
        expect(xProfileHandleOfUrl('https://x.com/Rigetti')).toBe('Rigetti');
        expect(xProfileHandleOfUrl('https://twitter.com/rigetti/')).toBe(
            'rigetti'
        );
        expect(xProfileHandleOfUrl('https://www.x.com/@IonQ_Inc?lang=en')).toBe(
            'IonQ_Inc'
        );
        expect(xProfileHandleOfUrl('http://mobile.twitter.com/a_b')).toBe(
            'a_b'
        );
    });

    it('글 주소와 그 밖의 하위 경로는 프로필이 아니다', () => {
        for (const url of [
            'https://x.com/Rigetti/status/1790000000000000000',
            'https://x.com/Rigetti/with_replies',
            'https://x.com/i/lists/123',
            'https://x.com/Rigetti/photo',
        ])
            expect(xProfileHandleOfUrl(url), url).toBeNull();
    });

    it('예약 경로, 다른 호스트, 모양이 틀린 값은 null', () => {
        for (const url of [
            'https://x.com/search?q=rigetti',
            'https://x.com/home',
            'https://x.com/hashtag',
            'https://x.com/intent',
            'https://x.com/',
            'https://netflix.com/Rigetti',
            'https://notx.com/Rigetti',
            'https://x.com.evil.example/Rigetti',
            'https://x.com/this_handle_is_too_long',
            'https://x.com/bad-handle',
            'javascript:alert(1)',
            'not a url',
        ])
            expect(xProfileHandleOfUrl(url), url).toBeNull();
    });
});

describe('xProfileHandlesOfUrls', () => {
    it('순서대로, 대소문자 무시하고 한 번씩, 상한까지', () => {
        expect(
            xProfileHandlesOfUrls(
                [
                    'https://x.com/Rigetti/status/1',
                    'https://x.com/Rigetti',
                    'https://example.com/',
                    'https://twitter.com/rigetti',
                    'https://x.com/RigettiFans',
                    'https://x.com/third',
                ],
                2
            )
        ).toEqual(['Rigetti', 'RigettiFans']);
        expect(xProfileHandlesOfUrls([], 5)).toEqual([]);
    });
});

describe('xProfileHandlesInHtml', () => {
    it('페이지가 건 X 링크의 핸들을 소문자로 한 번씩 얻는다', () => {
        const html = `
            <a href="https://x.com/Rigetti">X</a>
            <a href="https://twitter.com/rigetti/">Twitter</a>
            <a href="//www.x.com/@RigettiNews">News</a>
            <a href="https://x.com/Rigetti/status/123">our post</a>
            <script type="application/ld+json">{"sameAs":["https:\\/\\/x.com\\/RigettiIR"]}</script>
        `;
        expect(xProfileHandlesInHtml(html)).toEqual([
            'rigetti',
            'rigettinews',
            'rigettiir',
        ]);
    });

    it('HTML 주석 안의 링크는 세지 않는다', () => {
        const html = `
            <!-- <li><a href="https://twitter.com/oldhandle">Twitter</a></li> -->
            <!--
              <a href="https://x.com/another_old">X</a>
            -->
            <a href="https://x.com/live_one">X</a>
        `;
        expect(xProfileHandlesInHtml(html)).toEqual(['live_one']);
    });

    it('닫히지 않은 주석은 입력 끝까지 주석이다 — 그 뒤의 링크는 세지 않는다', () => {
        const html = `
            <a href="https://x.com/live_one">X</a>
            <!-- footer links removed
            <a href="https://x.com/hidden_one">X</a>
            <a href="https://twitter.com/hidden_two">Twitter</a>
        `;
        expect(xProfileHandlesInHtml(html)).toEqual(['live_one']);
        // 닫힌 주석 뒤의 링크는 그대로 센다(주석이 끝까지 번지지 않는다).
        expect(
            xProfileHandlesInHtml(
                '<!-- a --><a href="https://x.com/after_one">X</a><!-- b'
            )
        ).toEqual(['after_one']);
    });

    it('공유·검색 같은 예약 경로와 다른 사이트의 주소는 핸들이 아니다', () => {
        const html = `
            <a href="https://twitter.com/intent/tweet?url=x">share</a>
            <a href="https://x.com/share?text=hi">share</a>
            <a href="https://x.com/search?q=acme">search</a>
            <a href="https://www.netflix.com/title/1">not x</a>
            <a href="https://box.com/acme">not x</a>
            <img src="//static.ads-twitter.com/uwt.js">
        `;
        expect(xProfileHandlesInHtml(html)).toEqual([]);
    });
});
