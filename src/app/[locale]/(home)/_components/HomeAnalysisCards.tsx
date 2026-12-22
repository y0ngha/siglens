import { useTranslations } from 'next-intl';
import { useAssetLabel } from '@/shared/i18n/assetLabel';
import type { Locale } from '@/shared/i18n/locales';
import { displayTicker } from '@/shared/lib/displayTicker';
import { HomeCardCarousel } from '@/widgets/home/HomeCardCarousel';
import type { HomeAnalysisCard as HomeAnalysisCardData } from '../_lib/loadHomeAnalysisCards';
import { HomeAnalysisCard } from './HomeAnalysisCard';

interface HomeAnalysisCardsProps {
    readonly cards: readonly HomeAnalysisCardData[];
    readonly locale: Locale;
}

/**
 * 홈의 "지금 이런 흐름이에요" — 처음 온 사람이 종목을 열기 전에 실제 결과를 넘겨 본다. 카드는 서버가 모두 그려
 * HTML에 담고(크롤러가 따라갈 종목 링크), 저절로 넘기는 일만 클라이언트(`HomeCardCarousel`)가 한다.
 */
export function HomeAnalysisCards({ cards, locale }: HomeAnalysisCardsProps) {
    const t = useTranslations('app.home.analysisCards');
    const assetLabel = useAssetLabel();
    return (
        <HomeCardCarousel
            heading={t('heading')}
            items={cards.map(card => {
                const name = assetLabel(
                    card.symbol,
                    displayTicker(card.symbol)
                );
                return {
                    id: card.symbol,
                    name,
                    card: (
                        <HomeAnalysisCard
                            card={card}
                            name={name}
                            locale={locale}
                        />
                    ),
                };
            })}
        />
    );
}
