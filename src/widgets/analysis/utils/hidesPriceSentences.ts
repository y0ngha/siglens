import { LOCKED_PRICE_TEXT } from '@/shared/lib/lockedPriceText';
import type { PanelSkillResults } from './panelSkillResults';

/**
 * '원본' 보기에 **보이는** 글(요약, 패턴·전략 카드) 어딘가에서 잠긴 가격 문장이 빠지는가. 카드는 닫혀 있어 펼치기 전에는
 * 빠진 줄 모르므로, 패널이 요약 아래에서 한 번 알린다. 대순환 카드는 설명 대신 `cycle`을 그려 세지 않는다.
 */
export function hidesPriceSentences(
    summary: string,
    { detectedPatterns, strategies }: PanelSkillResults
): boolean {
    return [
        summary,
        ...detectedPatterns.map(pattern => pattern.summary),
        ...strategies
            .filter(strategy => strategy.cycle === undefined)
            .map(strategy => strategy.summary),
    ].some(text => text.includes(LOCKED_PRICE_TEXT));
}
