import { GUEST_CHAT_LOG_EFFECTIVE_AT } from '@/shared/config/guestChatLog';
import { isDefaultOnFlagEnabled } from '@/shared/lib/defaultOnEnvFlag';

/**
 * `GUEST_CHAT_LOG_ENABLED` — 비회원 대화 저장을 끄는 스위치. 비우면 켜짐이고 `false`/`0`/`off`/`no`만 끈다
 * (`isDefaultOnFlagEnabled`). 시행일 이후에도 이 스위치가 꺼져 있으면 저장하지 않는다.
 */
export function isGuestChatLogSwitchOn(): boolean {
    return isDefaultOnFlagEnabled(process.env.GUEST_CHAT_LOG_ENABLED);
}

/**
 * 지금 비회원 대화를 저장하는가 — 방침 시행일(`GUEST_CHAT_LOG_EFFECTIVE_AT`) 이후이고 스위치가 켜져 있을 때만 참.
 * 서버의 저장 경로와 화면의 안내 문구가 **같은 함수**를 쓴다. 안내가 저장보다 먼저 나오거나 저장이 안내 없이
 * 돌지 않게 한다.
 */
export function isGuestChatLogActive(now: Date): boolean {
    return (
        isGuestChatLogSwitchOn() &&
        now.getTime() >= Date.parse(GUEST_CHAT_LOG_EFFECTIVE_AT)
    );
}

/** 렌더 경로에서 `new Date()`를 직접 부르지 않도록 지금 시각으로 {@link isGuestChatLogActive}를 묻는다. */
export function isGuestChatLogActiveNow(): boolean {
    return isGuestChatLogActive(new Date());
}
