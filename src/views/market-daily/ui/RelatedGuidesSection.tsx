import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ArticleSection as Section } from './ArticleSection';

export interface RelatedGuideLink {
    readonly slug: string;
    readonly title: string;
}

interface RelatedGuidesSectionProps {
    readonly id: string;
    readonly heading: string;
    readonly guides: readonly RelatedGuideLink[];
}

/**
 * "관련 용어 해설" — 글에 나온 지표의 가이드(`/guide/macro/<slug>`) 링크 목록. 라우트가 카탈로그에서 공개된 해설만 골라 넘기므로
 * 여기서는 거르지 않고, 없으면 구역을 그리지 않는다.
 */
export function RelatedGuidesSection({
    id,
    heading,
    guides,
}: RelatedGuidesSectionProps) {
    if (guides.length === 0) return null;
    return (
        <Section id={id} heading={heading}>
            <ul className="flex flex-col items-start gap-1">
                {guides.map(guide => (
                    <li key={guide.slug}>
                        <Link
                            href={`/guide/macro/${guide.slug}`}
                            prefetch={false}
                            className={LINK_ACTION}
                        >
                            {guide.title} <span aria-hidden="true">→</span>
                        </Link>
                    </li>
                ))}
            </ul>
        </Section>
    );
}
