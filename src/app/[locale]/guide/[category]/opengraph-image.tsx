import { notFound } from 'next/navigation';
import { requireCategory } from '@/app/[locale]/guide/_lib/guideRoute';
import { buildMarketOgImage } from '@/entities/og-image/server/buildMarketOgImage';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from '@/shared/lib/og';
import { loadGuideCategoryCopy } from '@/views/guide/lib/guideCopy';

/**
 * 시장 용어 해설(`macro`) 허브의 공유 카드: 분류 제목만 싣는다. 다른 분류는 공용 이미지를 계속 쓰므로 404다(페이지 메타데이터가
 * 이 주소를 가리키지 않는다). 읽기 없이 정적으로 그리고 하루마다 다시 만든다.
 */
export const dynamic = 'force-static';
export const revalidate = 86400; // 24h

export const size = { width: OG_IMAGE_WIDTH, height: OG_IMAGE_HEIGHT };
export const contentType = 'image/png';
/** Next가 모듈 스코프 상수로 요구해 로케일별로 낼 수 없다. 본문은 한국어 전용이라 영어 한 줄만 둔다. */
export const alt = 'SIGLENS market glossary';

// 빈 배열 = on-demand ISR(페이지와 같다, src/app/CLAUDE.md#AP-1).
export async function generateStaticParams() {
    return [];
}

interface Props {
    params: Promise<{ locale: string; category: string }>;
}

export default async function Image({ params }: Props) {
    const { category: segment } = await params;
    const category = requireCategory(segment);
    if (category !== 'macro') notFound();
    const copy = await loadGuideCategoryCopy(DEFAULT_LOCALE);
    return buildMarketOgImage({
        dateLabel: '',
        title: copy.seoTitle[category],
        moves: [],
    });
}
