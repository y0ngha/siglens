import { getTranslations } from 'next-intl/server';
import { buildMarketOgImage } from '@/entities/og-image/server/buildMarketOgImage';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from '@/shared/lib/og';
import { marketName } from '@/views/market-daily/lib/marketName';

/**
 * `/market/daily/kr` 시장 허브의 공유 카드: 허브 제목만 싣는다. 제목은 페이지 메타데이터(`marketHubMetadata`)와 같은 문구다.
 */
export const dynamic = 'force-static';
export const revalidate = 86400; // 24h

export const size = { width: OG_IMAGE_WIDTH, height: OG_IMAGE_HEIGHT };
export const contentType = 'image/png';
/** Next가 모듈 스코프 상수로 요구해 로케일별로 낼 수 없다. 영어 한 줄만 둔다. */
export const alt = 'SIGLENS Korea market reports';

export default async function Image() {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'views.market-daily',
    });
    return buildMarketOgImage({
        dateLabel: '',
        title: t('marketHubTitle', { market: marketName('kr', t) }),
        moves: [],
    });
}
