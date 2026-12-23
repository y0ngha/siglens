import { isPublicApiEnabled } from '@/shared/api/publicApiEnabled';

/** 지정 회원 전용 상태인가. 전체 출시면 공개 계약의 도구만 남긴다. */
export function isOwnerOnlyMode(): boolean {
    return !isPublicApiEnabled();
}
