'use client';

import { useAuthHint } from '@/entities/auth/hooks/useAuthHint';
import { useCurrentUser } from '@/entities/auth/hooks/useCurrentUser';
import { HomeWatchlistCard } from '../HomeWatchlistCard';

/**
 * 홈의 "내 관심종목" 카드. 자리는 홈 페이지가 정한다: DOM에서는 오늘의 시장 아래이고, 회원 화면에서는
 * `globals.css`가 `<html data-auth-hint="member">`(첫 페인트 전에 찍힌다)로 카드를 검색 바로 아래로 올린다.
 * CSS만으로 옮기므로 하이드레이션 전후로 자리가 바뀌지 않는다.
 *
 * 이 컴포넌트가 회원 여부로 정하는 것은 빈 카드의 다음 행동뿐이다. 비회원은 아래 인기 종목 링크, 검색 바로
 * 아래에 카드가 서는 회원은 채움 "종목 검색하기"다. 회원 추정은 `useWatchlist`와 같은 규칙(힌트 쿠키 또는 확정된
 * 세션)이다.
 */
export function HomeWatchlistSlot() {
    const hasAuthHint = useAuthHint();
    const { data: currentUser } = useCurrentUser();
    const isMemberLikely = hasAuthHint || currentUser != null;
    return (
        <HomeWatchlistCard
            emptyAction={isMemberLikely ? 'search' : 'popular'}
        />
    );
}
