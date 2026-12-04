'use client';

import type { ReactNode } from 'react';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { SearchIcon } from '@/shared/ui/StrokeIcons';
import { useOpenTickerSearch } from '../hooks/useOpenTickerSearch';

interface OpenTickerSearchButtonProps {
    /** 버튼 이름. 누르면 일어나는 일로 쓴다("종목 검색하기", "종목 분석 보러 가기"). */
    readonly children: ReactNode;
    /** 크기·폭. 톤은 채움(`BUTTON_PRIMARY`)으로 고정이다. */
    readonly className?: string;
}

/**
 * 헤더의 종목 검색을 여는 채움 버튼. 화면의 주 버튼이 "종목을 찾는 것"인 자리(홈의 빈 관심종목,
 * 백테스트 맨 아래)에서 쓴다. 검색 화면을 따로 두지 않고 헤더 검색(`useOpenTickerSearch`)을 그대로 연다.
 */
export function OpenTickerSearchButton({
    children,
    className,
}: OpenTickerSearchButtonProps) {
    const openSearch = useOpenTickerSearch();
    return (
        <button
            type="button"
            onClick={openSearch}
            className={cn(BUTTON_PRIMARY, 'h-11 px-5 text-sm', className)}
        >
            <SearchIcon className="size-4" />
            {children}
        </button>
    );
}
