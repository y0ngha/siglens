import { useTranslations } from 'next-intl';

type FundNameLabels = Readonly<Record<string, string>>;

/**
 * 공급자가 영어로 주는 자산 종류, 섹터, 추종 자산 이름의 번역. 표에 없는 이름은 호출부가 원문을 그대로 쓴다. 지수 이름
 * (`S&P 500`)과 국가 이름은 원문이 나간다.
 */
export function useFundNameLabels(): {
    readonly assetClass: FundNameLabels;
    readonly sector: FundNameLabels;
    readonly tracks: FundNameLabels;
} {
    const t = useTranslations('widgets.fundamental.fund');
    return {
        assetClass: {
            Equity: t('assetClass.equity'),
            'Fixed Income': t('assetClass.fixedIncome'),
            Commodities: t('assetClass.commodities'),
            'Real Estate': t('assetClass.realEstate'),
            Currency: t('assetClass.currency'),
        },
        sector: {
            Technology: t('sector.technology'),
            'Financial Services': t('sector.financialServices'),
            Healthcare: t('sector.healthcare'),
            'Consumer Cyclical': t('sector.consumerCyclical'),
            'Consumer Defensive': t('sector.consumerDefensive'),
            'Communication Services': t('sector.communicationServices'),
            Industrials: t('sector.industrials'),
            Energy: t('sector.energy'),
            Utilities: t('sector.utilities'),
            'Basic Materials': t('sector.basicMaterials'),
            'Real Estate': t('sector.realEstate'),
            'Cash & Others': t('sector.cashAndOthers'),
        },
        tracks: {
            '20+ year US Treasury bonds': t('tracks.longTreasury'),
            Gold: t('tracks.gold'),
            Silver: t('tracks.silver'),
            Bitcoin: t('tracks.bitcoin'),
        },
    };
}
