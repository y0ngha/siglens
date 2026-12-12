import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { setGuestAlertKnown } from './guestAlertIdentity';

/**
 * 비회원이 마지막 받을 것을 꺼 서버가 신청 정보와 쿠키를 지웠을 때 화면 쪽을 맞춘다: 이 탭은 더 이상 그 주소를 알지 못하고,
 * 패널 상태는 처음(주소 확인부터)으로 돌아간다. 종목 패널과 공포 탐욕 패널의 스위치와 칩이 함께 쓴다.
 */
export function forgetGuestAlert(
    queryClient: QueryClient,
    queryKey: QueryKey
): void {
    setGuestAlertKnown(false);
    queryClient.setQueryData(queryKey, {
        status: 'new',
        accountEmail: null,
    } as const);
}
