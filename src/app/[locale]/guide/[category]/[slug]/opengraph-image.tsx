import { notFound } from 'next/navigation';
import {
    requireCategory,
    requireEntry,
} from '@/app/[locale]/guide/_lib/guideRoute';
import { loadGuideCatalog } from '@/entities/guide/api';
import { buildMarketOgImage } from '@/entities/og-image/server/buildMarketOgImage';
import { degradedOgImageResponse } from '@/entities/og-image/server/degradedOgImageResponse';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from '@/shared/lib/og';

/**
 * 시장 용어 해설(`macro`) 항목의 공유 카드: 항목의 SEO 제목만 싣는다(페이지 `<title>`과 같은 문구). 다른 분류는 공용 이미지를
 * 계속 쓰므로 404다. 카탈로그를 읽지 못하면 503(`no-store`)이다 — 대체 이미지를 그리면 그 이미지가 재생성 주기 동안 굳는다.
 */
export const dynamic = 'force-static';
export const revalidate = 86400; // 24h

export const size = { width: OG_IMAGE_WIDTH, height: OG_IMAGE_HEIGHT };
export const contentType = 'image/png';
/** Next가 모듈 스코프 상수로 요구해 로케일별로 낼 수 없다. 본문은 한국어 전용이라 영어 한 줄만 둔다. */
export const alt = 'SIGLENS market term explainer';

// 빈 배열 = on-demand ISR(페이지와 같다, src/app/CLAUDE.md#AP-1).
export async function generateStaticParams() {
    return [];
}

interface Props {
    params: Promise<{ locale: string; category: string; slug: string }>;
}

export default async function Image({ params }: Props) {
    const { category: segment, slug } = await params;
    const category = requireCategory(segment);
    if (category !== 'macro') notFound();
    const catalog = await loadGuideCatalog(DEFAULT_LOCALE);
    if (catalog === null) return degradedOgImageResponse();
    const entry = requireEntry(catalog, category, slug);
    return buildMarketOgImage({
        dateLabel: '',
        title: entry.seoTitle,
        moves: [],
    });
}
