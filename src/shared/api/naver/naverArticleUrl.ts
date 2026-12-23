const NAVER_ARTICLE_HOST = 'n.news.naver.com';
/** `/mnews/article/<언론사>/<기사>`와 `/article/<언론사>/<기사>`. 스포츠·연예 기사는 다른 호스트라 여기에 맞지 않는다. */
const NAVER_ARTICLE_PATH_RE = /^\/(?:mnews\/)?article\/\d+\/\d+/;

/**
 * 본문을 읽을 수 있는 네이버 기사 페이지 주소(`n.news.naver.com`)인가. https와 호스트·경로를 모두 본다. 순수 함수라
 * 피드 정규화(`mergeNaverNewsBatches`)가 서버 전용 본문 읽기 모듈 없이 쓴다.
 */
export function isNaverArticleUrl(url: string | undefined): url is string {
    // Stryker disable next-line ConditionalExpression: 결과가 같음 — `new URL(undefined)`도 던져 아래 catch가 false를 낸다
    if (url === undefined) return false;
    try {
        const parsed = new URL(url);
        return (
            parsed.protocol === 'https:' &&
            parsed.host === NAVER_ARTICLE_HOST &&
            NAVER_ARTICLE_PATH_RE.test(parsed.pathname)
        );
    } catch {
        return false;
    }
}
