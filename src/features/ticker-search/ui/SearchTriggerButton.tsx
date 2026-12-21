'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import { SearchIcon } from '@/shared/ui/StrokeIcons';
import { SEARCH_PLACEHOLDER_KEY } from '../lib/searchLabels';

interface SearchTriggerButtonProps {
    onClick: () => void;
    className?: string;
}

/**
 * 헤더의 검색 진입점(`lg` 미만). **입력창 모양의 버튼**이고, 누르면 전체화면 오버레이가 열린다.
 *
 * 아이콘만 두면 검색이 메뉴 아이콘들 사이에 묻혀 "여기서 종목을 찾는다"가 보이지 않는다. 남는 폭을 전부
 * 받아(`w-full`, 래퍼가 `flex-1`) 입력창처럼 보이게 하되 실제 `<input>`은 쓰지 않는다 — 타이핑을 받지 못하는
 * 입력이 포커스만 먹고 키보드를 올리면 "먹통"으로 읽힌다(홈 히어로 트리거와 같은 이유).
 *
 * `aria-label`을 두지 않는다. 보이는 문구가 곧 접근 이름이어야 한다(WCAG 2.5.3 Label in Name). 폭이 좁으면 문구가
 * `truncate`로 잘리지만 이름은 전체 문구다.
 *
 * 아이콘은 `shared/ui/StrokeIcons`의 **인라인 SVG**다. 이 버튼은 root layout의 `SearchOverlayProvider`와 헤더의
 * `HeaderSearch`(둘 다 클라이언트 컴포넌트)를 통해 33개 전 라우트의 first-load 청크에
 * 들어간다. 아이콘 패키지를 들이면 그 무게가 그대로 전역으로 퍼진다.
 * `widgets/layout/HeaderMobileMenu`도 같은 이유로 인라인 SVG를 쓴다.
 */
export function SearchTriggerButton({
    onClick,
    className,
}: SearchTriggerButtonProps) {
    const t = useTranslations('features.ticker-search');
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                // 높이 44px — WCAG 2.5.8 최소 타깃.
                'flex h-11 w-full min-w-0 touch-manipulation items-center gap-2 rounded-lg border border-border-control bg-secondary-800 px-3',
                'text-left text-sm text-secondary-400 transition-colors hover:border-primary-500',
                'focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none',
                className
            )}
        >
            <SearchIcon className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate">
                {t(SEARCH_PLACEHOLDER_KEY)}
            </span>
        </button>
    );
}
