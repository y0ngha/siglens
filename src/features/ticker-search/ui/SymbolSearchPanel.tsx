'use client';

import { useTranslations } from 'next-intl';
import { useRef } from 'react';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { SearchIcon } from '@/shared/ui/StrokeIcons';
import { useRecentSearches } from '../hooks/useRecentSearches';
import { focusSearchSurface } from '../lib/focusSearchSurface';
import { SEARCH_PLACEHOLDER_KEY } from '../lib/searchLabels';
import { useSearchOverlayTrigger } from '../model/SearchOverlayContext';
import { HeroRecentSearches } from './HeroRecentSearches';
import { TickerAutocomplete } from './TickerAutocomplete';

interface SymbolSearchPanelProps {
    className?: string;
    /**
     * 모바일 트리거 끝에 채움 모양의 "검색"을 붙인다. 검색이 그 화면의 주 행동인 홈 히어로만 켠다 — 404처럼
     * 다른 채움 버튼("홈으로 돌아가기")이 이미 있는 화면에서는 채움이 둘이 된다(DESIGN.md#DS-20).
     */
    showSubmitHint?: boolean;
}

/**
 * 홈 히어로(와 404 화면)의 검색 패널. 브레이크포인트마다 검색 표면이 다르다 — 모바일은
 * 전체화면 오버레이를 여는 트리거, 데스크톱(`lg`)은 인라인 자동완성. 아래에 최근 검색 칩을 둔다.
 */
export function SymbolSearchPanel({
    className,
    showSubmitHint = false,
}: SymbolSearchPanelProps) {
    const t = useTranslations('features.ticker-search');
    const triggerRef = useRef<HTMLButtonElement>(null);
    const desktopSearchRef = useRef<HTMLDivElement>(null);

    const { recentSearches, addSearch, removeSearch, clearAll } =
        useRecentSearches();
    const overlay = useSearchOverlayTrigger();

    // 칩 행이 사라진 뒤 그 행에서 이어질 만한 유일한 행동은 검색이다.
    function focusVisibleSearchSurface() {
        focusSearchSurface(triggerRef.current, desktopSearchRef.current);
    }

    return (
        <div className={cn('flex w-full flex-col', className)}>
            {/*
                모바일에서는 히어로 검색창이 **트리거**다.
                폭이 아니라 키보드가 문제여서다 — 이 입력은 이미 전폭이지만, 탭하면
                키보드가 화면의 45%를 먹어 앵커드 드롭다운에 남는 세로가 ~140px(항목
                2~3개)뿐이다. 헤더 검색과 같은 전체화면 오버레이로 보내 검색 경험을
                한 벌로 유지한다.

                겉모습은 그대로 둔다 — 홈의 주 행동 유도라 시각적 앵커가 필요하다.
                실제 `<input>` 대신 버튼을 쓰는 이유는, 타이핑을 받지 못하는 입력이
                포커스만 먹고 키보드를 올리면 사용자가 "먹통"으로 읽기 때문이다.
            */}
            {/* provider가 없으면(테스트·스토리북) 트리거 자체를 렌더하지 않는다.
                누르면 아무 일도 없는 컨트롤을 홈의 주 CTA 자리에 두는 것보다 낫다 —
                `HeaderSearch`와 같은 정책. */}
            {overlay && (
                <button
                    ref={triggerRef}
                    type="button"
                    onClick={overlay.open}
                    // aria-label을 두지 않는다. 버튼의 텍스트가 곧 접근 이름이 되고,
                    // 그게 화면에 보이는 문구와 일치해야 한다(WCAG 2.5.3 Label in Name).
                    className={cn(
                        'focus-glow flex h-12 w-full touch-manipulation items-center gap-2 rounded-lg border border-border-control bg-secondary-800 pl-4',
                        showSubmitHint ? 'pr-1.5' : 'pr-4',
                        'text-left text-base text-secondary-400 transition-colors hover:border-primary-500 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none lg:hidden'
                    )}
                >
                    <SearchIcon className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">
                        {t(SEARCH_PLACEHOLDER_KEY)}
                    </span>
                    {/* 이 화면의 주 행동이 검색이라는 걸 채움 모양으로 보여 준다(DESIGN.md#DS-20). 버튼 안의
                        장식이라 따로 누를 수 없고 접근 이름에도 넣지 않는다. 보이는 "검색"은 위 문구에 이미
                        들어 있어 이름과 보이는 라벨이 어긋나지 않는다(WCAG 2.5.3). 데스크톱 자동완성의
                        "검색" 버튼과 같은 키다. */}
                    {showSubmitHint && (
                        <span
                            aria-hidden="true"
                            className={cn(
                                BUTTON_PRIMARY,
                                'h-9 shrink-0 px-4 text-sm'
                            )}
                        >
                            {t('TickerAutocomplete.4f5a3f')}
                        </span>
                    )}
                </button>
            )}
            <div ref={desktopSearchRef} className="hidden lg:block">
                <TickerAutocomplete
                    size="lg"
                    onSelect={addSearch}
                    showWatchlistStar
                />
            </div>

            <HeroRecentSearches
                entries={recentSearches}
                onSelect={addSearch}
                onRemove={removeSearch}
                onClearAll={clearAll}
                onEmptied={focusVisibleSearchSurface}
                className="mt-4"
            />
        </div>
    );
}
