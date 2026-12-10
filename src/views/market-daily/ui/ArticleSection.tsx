import type { ReactNode } from 'react';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';

interface ArticleSectionProps {
    readonly id: string;
    readonly heading: string;
    readonly children: ReactNode;
}

/** 본문 구역 하나. 제목 `id`는 구역마다 달라야 한다(`aria-labelledby`). */
export function ArticleSection({ id, heading, children }: ArticleSectionProps) {
    return (
        <section aria-labelledby={id} className="mt-10">
            <h2 id={id} className={HEADING_SECTION}>
                {heading}
            </h2>
            <div className="mt-3">{children}</div>
        </section>
    );
}
