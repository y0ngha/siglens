import type { MarketArticleSource } from '@/entities/market-article/model';
import { isNamedOutlet } from '@/entities/market-issue/lib/normalizeOutlet';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';

interface ArticleSourcesProps {
    readonly heading: string;
    readonly sources: readonly MarketArticleSource[];
}

/** 저장된 JSON에서 온 주소라 `javascript:` 같은 스킴을 걸러 `http(s)`만 링크로 낸다. */
function isHttpUrl(value: string): boolean {
    try {
        const { protocol } = new URL(value);
        return protocol === 'https:' || protocol === 'http:';
    } catch {
        return false;
    }
}

/**
 * 서술이 근거로 삼은 기사 목록. 출처를 밝혀야 "~로 보도됐어요" 같은 문장을 독자가 확인할 수 있다.
 * 기사 제목은 한국어 요약본이고 링크는 원문 기사다. 외부 링크라 `nofollow`다. 이름을 모르는 매체는 주소(도메인)를 이름처럼
 * 보이지 않고 비워 둔다 — 사이트 주소만 온 FMP 기사도 같다.
 */
export function ArticleSources({ heading, sources }: ArticleSourcesProps) {
    if (sources.length === 0) return null;
    return (
        <section aria-labelledby="market-article-sources-heading">
            <h2 id="market-article-sources-heading" className={HEADING_SECTION}>
                {heading}
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
                {sources.map(source => (
                    <li key={source.id} className="text-secondary-300">
                        {isHttpUrl(source.url) ? (
                            <a
                                href={source.url}
                                target="_blank"
                                rel="nofollow noopener noreferrer"
                                className="tap-target rounded text-primary-300 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                            >
                                {source.titleKo}
                            </a>
                        ) : (
                            source.titleKo
                        )}
                        {isNamedOutlet(source.publisher) && (
                            <>
                                {' '}
                                <span className="text-secondary-400">
                                    {source.publisher}
                                </span>
                            </>
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}
