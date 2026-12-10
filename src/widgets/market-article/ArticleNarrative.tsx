import type { MarketArticleNarrative } from '@/entities/market-article/model';

interface ArticleNarrativeProps {
    readonly narrative: MarketArticleNarrative;
}

/**
 * 시장 글의 서술: 요약 한 덩이와 3~6개 단락.
 *
 * 단락 사이는 한 줄 비운다(`space-y-4`). 단락 **안**의 `\n`은 맥락이 바뀌는 자리의 줄바꿈이라
 * (core 글쓰기 규칙: 이어지는 사실은 한 문단에 묶고, 맥락이 바뀔 때 줄을 나눈다) `whitespace-pre-line`으로
 * 그 줄바꿈을 그대로 보인다. 이 속성이 없으면 HTML이 `\n`을 공백으로 접어 두 줄이 한 줄로 이어 붙는다.
 *
 * 서술은 항상 한국어 원문이다. 호출부(`MarketArticlePage`)가 `lang="ko"` 영역 안에 둔다.
 */
export function ArticleNarrative({ narrative }: ArticleNarrativeProps) {
    return (
        <div className="space-y-4">
            <p className="text-base leading-7 font-medium text-pretty whitespace-pre-line text-secondary-100">
                {narrative.summary}
            </p>
            {narrative.paragraphs.map((paragraph, index) => (
                <p
                    key={`${paragraph.topic}-${index}`}
                    className="text-sm leading-7 text-pretty whitespace-pre-line text-secondary-200"
                >
                    {paragraph.body}
                </p>
            ))}
        </div>
    );
}
