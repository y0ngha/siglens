vi.mock('server-only', () => ({}));
vi.mock('@/shared/api/externalFetch', () => ({
    fetchExternalText: vi.fn(),
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchExternalText } from '@/shared/api/externalFetch';
import {
    fetchNaverArticleBody,
    NAVER_ARTICLE_BODY_MAX_CHARS,
    parseNaverArticleBody,
} from '../naverArticleBody';

const URL_OF_ARTICLE = 'https://n.news.naver.com/mnews/article/055/0001234567';

function page(body: string): string {
    return `<html><body><div class="media_end_head">제목</div><article id="dic_area" class="go_trans _article_content">${body}</article><div class="byline">기자</div></body></html>`;
}

describe('parseNaverArticleBody', () => {
    describe('본문 영역이 있을 때', () => {
        it('줄바꿈을 살려 글만 뽑고, 사진 설명·스크립트·엔티티를 정리한다', () => {
            const html = page(
                '코스피가 0.97% 올랐습니다.<br><br>' +
                    '<span class="end_photo_org"><img src="x.jpg"><em class="img_desc">사진 설명</em></span>' +
                    '<script>var a = 1;</script>' +
                    '기관만 1조원 넘게 &quot;순매수&quot;하며&nbsp;지수를   끌어올렸습니다.<br>'
            );

            expect(parseNaverArticleBody(html)).toEqual({
                text: '코스피가 0.97% 올랐습니다.\n기관만 1조원 넘게 "순매수"하며 지수를 끌어올렸습니다.',
                truncated: false,
            });
        });

        it('상한보다 긴 본문은 상한에서 자르고 잘렸다고 알린다', () => {
            const long = '가'.repeat(NAVER_ARTICLE_BODY_MAX_CHARS + 10);

            const body = parseNaverArticleBody(page(long));

            expect(body?.text.length).toBe(NAVER_ARTICLE_BODY_MAX_CHARS);
            expect(body?.truncated).toBe(true);
        });

        it('상한과 같은 길이는 자르지 않는다', () => {
            const exact = '가'.repeat(NAVER_ARTICLE_BODY_MAX_CHARS);

            expect(parseNaverArticleBody(page(exact))).toEqual({
                text: exact,
                truncated: false,
            });
        });
    });

    describe('본문을 찾지 못할 때', () => {
        it('본문 영역이 없거나 글이 비면 null이다', () => {
            expect(
                parseNaverArticleBody('<html><body>점검 중</body></html>')
            ).toBeNull();
            expect(
                parseNaverArticleBody(
                    page('<br><em class="img_desc">사진</em>')
                )
            ).toBeNull();
        });
    });
});

describe('fetchNaverArticleBody', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    });

    describe('페이지를 읽었을 때', () => {
        it('HTML 페이지로 요청하고 본문을 돌려준다', async () => {
            vi.mocked(fetchExternalText).mockResolvedValue({
                ok: true,
                data: page('본문입니다.'),
            });

            await expect(
                fetchNaverArticleBody(URL_OF_ARTICLE)
            ).resolves.toEqual({
                text: '본문입니다.',
                truncated: false,
            });
            expect(fetchExternalText).toHaveBeenCalledWith({
                service: 'NaverNews',
                url: URL_OF_ARTICLE,
                accept: 'text/html',
            });
            expect(console.warn).not.toHaveBeenCalled();
        });

        it('본문 영역이 없으면 null이고 경고를 남긴다', async () => {
            vi.mocked(fetchExternalText).mockResolvedValue({
                ok: true,
                data: '<html></html>',
            });

            await expect(
                fetchNaverArticleBody(URL_OF_ARTICLE)
            ).resolves.toBeNull();
            expect(console.warn).toHaveBeenCalledWith(
                '[naver-article] body not found in page'
            );
        });
    });

    describe('페이지를 못 읽었을 때', () => {
        it('던지지 않고 null이며 사유를 남긴다', async () => {
            vi.mocked(fetchExternalText).mockResolvedValue({
                ok: false,
                reason: 'http',
                status: 403,
            });

            await expect(
                fetchNaverArticleBody(URL_OF_ARTICLE)
            ).resolves.toBeNull();
            expect(console.warn).toHaveBeenCalledWith(
                '[naver-article] body unavailable:',
                'http:403'
            );
        });
    });
});
