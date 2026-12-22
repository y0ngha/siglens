'use client';

// 검색 결과 행이 관심종목 ★를 재사용한다. 반대 방향("종목 검색" 버튼이 오버레이를 여는 것)은
// shared/model/SearchOverlayTriggerContext로 풀어 두 슬라이스의 직접 순환을 두지 않는다.
// /watchlist의 "보유로 전환" 폼은 features 밖인 views/watchlist에서 조합한다.
import { SearchWatchlistStar } from '@/features/watchlist/ui/SearchWatchlistStar';
import { cn } from '@/shared/lib/cn';
import type { TickerSearchResult } from '@/shared/lib/types';
import { marketBadgeSpec, resultDisplayNames } from '../lib/resultDisplay';
import { MarketBadge } from './MarketBadge';

interface AutocompleteOptionProps {
    /** `aria-activedescendant`가 가리키는 id. */
    id: string;
    result: TickerSearchResult;
    /** 방향키로 활성화된 옵션인지. */
    isSelected: boolean;
    onSelect: (symbol: string, label: string) => void;
    onPrefetch: (symbol: string) => void;
    /** 옵션 옆에 관심종목 ★를 붙일지. */
    showWatchlistStar: boolean;
}

/**
 * 데스크톱 자동완성(`TickerAutocomplete`) listbox의 옵션 한 행.
 *
 * 옵션은 탭 정지점이 아니다(`tabIndex=-1`) — combobox에서 포커스는 늘 입력에 있고 활성
 * 옵션은 `aria-activedescendant`로만 가리킨다. 탭 정지점이면 Tab이 입력을 떠나 목록 안을
 * 돌고, 그 사이 입력은 열린 목록을 가진 채 포커스를 잃는다.
 *
 * 표시 규칙(한글명 우선·국내 종목 영문명 억제·시장 배지)은 오버레이와 공유한다
 * (`lib/resultDisplay.ts`).
 */
export function AutocompleteOption({
    id,
    result,
    isSelected,
    onSelect,
    onPrefetch,
    showWatchlistStar,
}: AutocompleteOptionProps) {
    const { primaryName, secondaryName } = resultDisplayNames(result);
    const badge = marketBadgeSpec(result);
    // 호버·방향키 강조는 행 전체에 칠한다 — ★가 붙으면 바깥 래퍼가 행이라 거기에, 아니면 옵션 자신에.
    // 옵션에만 칠하면 ★ 칸이 강조 밖에 남아 행이 둘로 잘려 보인다.
    const rowHighlight = cn(
        'hover:bg-secondary-700 transition-colors',
        isSelected && 'bg-secondary-700'
    );

    const option = (
        <button
            id={id}
            type="button"
            role="option"
            tabIndex={-1}
            aria-selected={isSelected}
            onClick={() => onSelect(result.symbol, primaryName)}
            onMouseEnter={() => onPrefetch(result.symbol)}
            className={cn(
                'focus-visible:ring-primary-500 px-4 py-2 text-left focus-visible:ring-1 focus-visible:outline-none',
                showWatchlistStar
                    ? 'min-w-0 flex-1'
                    : cn('w-full', rowHighlight)
            )}
        >
            {/* 회사명이 먼저, 티커가 뒤 — 사용자는 티커가 아니라 이름으로 종목을
                떠올린다(`삼성전자`, `애플`). 이름은 첫 줄을 혼자 써서 드롭다운 폭 전부를 갖는다 —
                티커·영문명과 한 줄을 나누면 이름이 가장 먼저 잘린다. 둘째 줄은 티커가 줄지 않고
                영문명이 먼저 줄어든다(DESIGN.md#DS-18). 시장 배지는 행 끝이다 — 이름 앞에 두면
                배지 폭(`코인`·`KOSPI`·`NASDAQ`)과 유무에 따라 행마다 이름이 시작하는 x가 달라진다.
                오버레이 행(`SearchResultRow`)과 같은 배치다. */}
            <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                    {/* 두 줄까지 보인다 — 한 줄 말줄임은 같은 말로 시작하는 결과를 가르는 끝말(… 넷플릭스 ETF)을
                        지운다. */}
                    <span className="line-clamp-2 font-medium text-secondary-100">
                        {primaryName}
                    </span>{' '}
                    <span className="mt-0.5 flex items-baseline gap-2">
                        <span className="shrink-0 text-xs text-secondary-400">
                            {result.symbol}
                        </span>
                        {secondaryName && (
                            <>
                                {' '}
                                <span className="truncate text-xs text-secondary-500">
                                    {secondaryName}
                                </span>
                            </>
                        )}
                    </span>
                </span>
                {badge && (
                    <>
                        {' '}
                        <MarketBadge {...badge} />
                    </>
                )}
            </div>
        </button>
    );
    if (!showWatchlistStar) return option;
    // 옵션 안에는 상호작용 요소를 둘 수 없어 ★를 옵션의 형제로 둔다. ★는 포인터 전용 보조
    // 컨트롤이라 접근성 트리에서 숨기고(`aria-hidden` + `tabIndex=-1`) — 그래야 listbox가 옵션만
    // 소유한다(`role="none"` 래퍼만으로는 ★ 버튼이 listbox의 자식으로 남는다). 보조기술 사용자는
    // 버튼 목록인 모바일 검색 오버레이의 ★나 종목 헤더 ☆로 담는다.
    return (
        <div role="none" className={cn('flex items-center', rowHighlight)}>
            {option}
            <SearchWatchlistStar
                symbol={result.symbol}
                label={primaryName}
                focusable={false}
                className="mr-1 size-9"
            />
        </div>
    );
}
