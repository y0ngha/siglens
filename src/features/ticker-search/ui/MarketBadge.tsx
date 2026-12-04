import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import type { BadgeTone, MarketBadgeSpec } from '../lib/resultDisplay';

const BADGE_TONE_CLASS: Record<BadgeTone, string> = {
    crypto: 'bg-primary-900/40 text-primary-300',
    kr: 'bg-primary-800/40 text-primary-200',
    us: 'bg-secondary-700/60 text-secondary-300',
};

interface MarketBadgeProps extends MarketBadgeSpec {
    /** 호출부가 행 안의 자리를 조정할 때 덧붙이는 클래스. 두 소비자는 지금 쓰지 않는다. */
    readonly className?: string;
}

/**
 * 결과 행 끝에 붙는 시장 배지. 두 소비자(오버레이 `SearchResultRow`·데스크톱 `AutocompleteOption`)
 * 모두 이름·티커 뒤, 행 끝에 둔다 — 앞이나 사이에 두면 배지 폭과 유무가 행마다 글자 위치를 흔든다.
 *
 * `self-center`로 세로 정렬을 자기 안에서 고정한다. 두 소비자 모두 지금은 이름 두 줄 열과 배지를
 * `items-center` 행에 나란히 두지만, 배지를 `items-baseline` 줄(티커·영문명 줄)에 넣으면 정렬을
 * 상속받아 배지의 **글자** 밑선이 줄 밑선에 맞춰지고 위아래 패딩만큼 상자가 내려가 어긋난다.
 * 배지는 상자로 읽히는 요소라 상자의 세로 중앙이 맞아야 한다.
 */
export function MarketBadge({
    label,
    labelKey,
    tone,
    className,
}: MarketBadgeProps) {
    const tBadge = useTranslations('features.ticker-search.assetBadge');
    return (
        <span
            data-testid="market-badge"
            className={cn(
                'shrink-0 self-center rounded px-1.5 py-0.5 text-[0.625rem] leading-none font-semibold',
                BADGE_TONE_CLASS[tone],
                className
            )}
        >
            {labelKey ? tBadge(labelKey) : label}
        </span>
    );
}
