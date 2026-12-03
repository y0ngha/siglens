'use client';

import { useTranslations } from 'next-intl';
import type { PortfolioHoldingView } from '@/entities/portfolio/model';
import { currencyForSymbol } from '@/shared/config/marketProfile/registry';
import { trimTrailingZeros } from '@/shared/lib/trimTrailingZeros';

/**
 * 평단 칩·"더보기" 메뉴 항목의 글자. 보유가 없으면 "평단 설정", 있으면 "평단 $152.35, 10주". 두 자리가 같은
 * 문자열을 보여야 메뉴에서 연 패널과 데스크톱 칩이 다른 말을 하지 않는다.
 *
 * 통화는 심볼에서 유도한다(`currencyForSymbol`) — 라벨이 곧 버튼의 접근 가능한 이름이라 KR 종목(005930.KS)에
 * `$`가 붙으면 스크린리더에도 그대로 틀리게 읽힌다.
 */
export function useHoldingChipLabel(
    symbol: string,
    holding: PortfolioHoldingView | null
): string {
    const t = useTranslations('features.portfolio-holding');
    const tMisc = useTranslations('shared.ui.misc');
    if (holding === null) return t('PortfolioChip.40c48c');
    const currencyPrefix = currencyForSymbol(symbol) === 'KRW' ? '₩' : '$';
    return tMisc('holdingAverage', {
        v0: `${currencyPrefix}${trimTrailingZeros(holding.averagePrice)}`,
        v1: trimTrailingZeros(holding.quantity),
    });
}
