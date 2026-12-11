import type { MarketArticleMarketValue } from '@/shared/db/constants';
import type { MarketDailyTranslator } from '../ui/ArticleRowList';

/**
 * 시장 허브와 월별 보관함의 제목에 들어가는 시장 이름(`미국 증시`, `코스피`). 번역 키를 리터럴로 불러야 `i18n:extract`가
 * 키를 본다(`I18N.md#I18-18`). 시장 이름은 화면에 박지 않고 이 함수로 만든다(`I18N.md#I18-9`).
 */
export function marketName(
    market: MarketArticleMarketValue,
    t: MarketDailyTranslator
): string {
    return market === 'kr' ? t('marketNameKr') : t('marketNameUs');
}
