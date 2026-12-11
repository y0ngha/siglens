import { getTranslations } from 'next-intl/server';
import { buildMarketOgImage } from '@/entities/og-image/server/buildMarketOgImage';
import { resolveLocale } from '@/shared/i18n/locales';
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from '@/shared/lib/og';

/**
 * `/market/kr` 허브의 공유 카드: 로케일별 페이지 제목만 싣는다. 로케일을 넘기지 않으면 `getTranslations`가
 * 요청 스코프를 못 찾아 `force-static`에서 전 로케일이 한국어 카드가 된다.
 */
export const dynamic = 'force-static';
export const revalidate = 86400; // 24h

export const size = { width: OG_IMAGE_WIDTH, height: OG_IMAGE_HEIGHT };
export const contentType = 'image/png';
/** Next가 모듈 스코프 상수로 요구해 로케일별로 낼 수 없다. 영어 한 줄만 둔다. */
export const alt = 'SIGLENS Korea market overview';

interface Props {
    params: Promise<{ locale: string }>;
}

export default async function Image({ params }: Props) {
    const locale = resolveLocale((await params).locale);
    const t = await getTranslations({ locale, namespace: 'shared.seo' });
    return buildMarketOgImage({
        dateLabel: '',
        title: t('market.kr.title'),
        moves: [],
        locale,
    });
}
