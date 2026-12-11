import { getTranslations } from 'next-intl/server';
import { buildMarketOgImage } from '@/entities/og-image/server/buildMarketOgImage';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from '@/shared/lib/og';

/**
 * `/market/issues` 허브의 공유 카드: 허브 제목만 싣는다. 읽기 없이 정적으로 그린다.
 */
export const dynamic = 'force-static';
export const revalidate = 86400; // 24h

export const size = { width: OG_IMAGE_WIDTH, height: OG_IMAGE_HEIGHT };
export const contentType = 'image/png';
/** Next가 모듈 스코프 상수로 요구해 로케일별로 낼 수 없다. 영어 한 줄만 둔다. */
export const alt = 'SIGLENS market issues';

export default async function Image() {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'views.market-issues',
    });
    return buildMarketOgImage({
        dateLabel: '',
        title: t('indexTitle'),
        moves: [],
    });
}
