import { useTranslations } from 'next-intl';
import { marketDailyPathOf } from '@/entities/market-article/lib/articlePaths';
import type {
    MarketArticleKindValue,
    MarketArticleMarketValue,
} from '@/shared/db/constants';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { ROW_LINK_CLASSES } from '@/shared/lib/rowLinkStyles';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SUBSECTION, LABEL_KO } from '@/shared/lib/typographyStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';

/** 카드에 필요한 글의 일부. 목록 항목(`MarketArticleListItem`)이 그대로 맞는다. */
export interface LatestMarketArticle {
    readonly slug: string;
    readonly title: string;
    readonly summary: string | null;
    /** 글 종류. 없으면 장 마감 글이다(`/market`과 홈은 마감 글만 넘긴다). 허브는 장 시작 전 글도 넘긴다. */
    readonly kind?: MarketArticleKindValue;
    /** 어느 시장의 글인가. 없으면 미국이다(`/market`과 홈은 미국 마감 글만 넘긴다). 허브는 한국 글도 넘긴다. */
    readonly market?: MarketArticleMarketValue;
}

interface LatestMarketArticleCardProps {
    readonly article: LatestMarketArticle;
    /**
     * `card`: 제목, 요약, 링크가 있는 카드(`/market`). `row`: 한 줄 링크(홈 "오늘의 시장" 카드 안, 카드 안의 카드를 만들지 않는다).
     */
    readonly variant: 'card' | 'row';
    /** `card`의 제목 단계. 홈처럼 다른 섹션 안에 들어가면 `h3`. */
    readonly headingLevel?: 'h2' | 'h3';
    /** 제목 `id`가 겹치지 않게 호출부가 정한다. */
    readonly headingId?: string;
}

const DEFAULT_HEADING_ID = 'latest-market-article-heading';

/**
 * 가장 최근 증시 글(기본은 미국 마감 글, 허브는 장 시작 전 글과 한국 글도)로 가는 입구. `/market`과 홈에서 쓴다 — 고아 페이지를 막는 내부 링크다.
 *
 * 글의 제목·요약은 한국어 원문이라 `lang="ko"`를 달아 다른 로케일 화면 안에서도 언어가 맞게 읽힌다.
 * 카드 문구(라벨·링크)만 화면 로케일을 따른다. 동기 컴포넌트라 서버·테스트 어디서나 `useTranslations`로 읽는다.
 */
export function LatestMarketArticleCard({
    article,
    variant,
    headingLevel = 'h2',
    headingId = DEFAULT_HEADING_ID,
}: LatestMarketArticleCardProps) {
    const t = useTranslations('widgets.market-article');
    const kind = article.kind ?? 'close';
    const href = marketDailyPathOf({
        kind,
        slug: article.slug,
        market: article.market,
    });
    const eyebrow =
        kind === 'preopen' ? t('card.eyebrowPreopen') : t('card.eyebrow');
    const read = kind === 'preopen' ? t('card.readPreopen') : t('card.read');

    if (variant === 'row') {
        return (
            <Link href={href} prefetch={false} className={ROW_LINK_CLASSES}>
                <span className="min-w-0 flex-1">
                    <span className="block text-xs text-secondary-400">
                        {eyebrow}
                    </span>
                    <span
                        lang="ko"
                        className="mt-0.5 block text-sm font-medium text-secondary-100"
                    >
                        {article.title}
                    </span>
                </span>
                <ChevronDownIcon className="size-4 shrink-0 -rotate-90 text-secondary-500" />
            </Link>
        );
    }

    const Heading = headingLevel;
    return (
        <section
            aria-labelledby={headingId}
            className={cn(SURFACE_CARD, 'p-5')}
        >
            <p className={LABEL_KO}>{eyebrow}</p>
            <Heading
                id={headingId}
                lang="ko"
                className={cn(HEADING_SUBSECTION, 'mt-1')}
            >
                {article.title}
            </Heading>
            {article.summary !== null && (
                <p
                    lang="ko"
                    className="mt-2 line-clamp-3 text-sm leading-6 whitespace-pre-line text-secondary-300"
                >
                    {article.summary}
                </p>
            )}
            <Link
                href={href}
                prefetch={false}
                className={cn(LINK_ACTION, 'mt-3')}
            >
                {read} <span aria-hidden="true">→</span>
            </Link>
        </section>
    );
}
