import { afterEach, describe, expect, it, vi } from 'vitest';
import { GUEST_CHAT_LOG_EFFECTIVE_AT } from '@/shared/config/guestChatLog';
import {
    isGuestChatLogActive,
    isGuestChatLogActiveNow,
    isGuestChatLogSwitchOn,
} from '../guestChatLogEnabled';

const EFFECTIVE = Date.parse(GUEST_CHAT_LOG_EFFECTIVE_AT);

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('isGuestChatLogSwitchOn', () => {
    it('미설정·빈 값·true는 켜짐이다', () => {
        vi.stubEnv('GUEST_CHAT_LOG_ENABLED', undefined);
        expect(isGuestChatLogSwitchOn()).toBe(true);
        vi.stubEnv('GUEST_CHAT_LOG_ENABLED', '');
        expect(isGuestChatLogSwitchOn()).toBe(true);
        vi.stubEnv('GUEST_CHAT_LOG_ENABLED', 'true');
        expect(isGuestChatLogSwitchOn()).toBe(true);
    });

    it.each(['false', '0', 'off', 'no', ' FALSE '])('%j는 끈다', value => {
        vi.stubEnv('GUEST_CHAT_LOG_ENABLED', value);
        expect(isGuestChatLogSwitchOn()).toBe(false);
    });
});

describe('isGuestChatLogActive', () => {
    it('시행일 직전(1ms 전)에는 스위치가 켜져 있어도 꺼진다', () => {
        vi.stubEnv('GUEST_CHAT_LOG_ENABLED', undefined);
        expect(isGuestChatLogActive(new Date(EFFECTIVE - 1))).toBe(false);
    });

    it('시행일 정각부터 켜진다', () => {
        vi.stubEnv('GUEST_CHAT_LOG_ENABLED', undefined);
        expect(isGuestChatLogActive(new Date(EFFECTIVE))).toBe(true);
        expect(isGuestChatLogActive(new Date(EFFECTIVE + 86_400_000))).toBe(
            true
        );
    });

    it('시행일 이후에도 스위치를 끄면 꺼진다', () => {
        vi.stubEnv('GUEST_CHAT_LOG_ENABLED', 'false');
        expect(isGuestChatLogActive(new Date(EFFECTIVE + 86_400_000))).toBe(
            false
        );
    });

    it('스위치가 켜져 있어도 시행일 전이면 환경 값으로 앞당길 수 없다', () => {
        vi.stubEnv('GUEST_CHAT_LOG_ENABLED', 'true');
        expect(isGuestChatLogActive(new Date(EFFECTIVE - 86_400_000))).toBe(
            false
        );
    });
});

describe('isGuestChatLogActiveNow', () => {
    it('시스템 시계를 쓴다: 시행일 전에는 꺼지고 후에는 켜진다', () => {
        vi.stubEnv('GUEST_CHAT_LOG_ENABLED', undefined);
        vi.useFakeTimers();
        try {
            vi.setSystemTime(EFFECTIVE - 1);
            expect(isGuestChatLogActiveNow()).toBe(false);
            vi.setSystemTime(EFFECTIVE);
            expect(isGuestChatLogActiveNow()).toBe(true);
        } finally {
            vi.useRealTimers();
        }
    });
});
