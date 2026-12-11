import { getTranslations } from 'next-intl/server';
import { buildMarketOgImage } from '@/entities/og-image/server/buildMarketOgImage';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from '@/shared/lib/og';

/**
 * `/market/expectations`의 공유 카드: 이름만 싣는다. 페이지 제목은 그날 확률이 들어 매번 바뀌지만 카드는 읽기 없이 굽고 하루마다
 * 다시 만든다 — 값이 굳어 틀린 확률이 카드에 남지 않게 한다.
 */
export const dynamic = 'force-static';
export const revalidate = 86400; // 24h

export const size = { width: OG_IMAGE_WIDTH, height: OG_IMAGE_HEIGHT };
export const contentType = 'image/png';
/** Next가 모듈 스코프 상수로 요구해 로케일별로 낼 수 없다. 영어 한 줄만 둔다. */
export const alt = 'SIGLENS market expectations';

export default async function Image() {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'app.market.expectations',
    });
    return buildMarketOgImage({
        dateLabel: '',
        title: t('titleEmpty'),
        moves: [],
    });
}
