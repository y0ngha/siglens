vi.mock('server-only', () => ({}));

import { describe, expect, it, vi } from 'vitest';
import { isGuestConversationKey } from '../lib/guestConversationKey';
import { generateGuestConversationKey } from '../server/generateGuestConversationKey';

describe('generateGuestConversationKey', () => {
    it('base64url 22자(128비트)다', () => {
        expect(generateGuestConversationKey()).toMatch(/^[A-Za-z0-9_-]{22}$/);
    });

    it('입력이 없고 매번 다르다(쿠키·IP 같은 입력에서 만들 수 없다)', () => {
        expect(generateGuestConversationKey.length).toBe(0);
        const keys = new Set(
            Array.from({ length: 200 }, generateGuestConversationKey)
        );
        expect(keys.size).toBe(200);
    });

    it('만든 키는 모양 검사를 통과한다', () => {
        expect(isGuestConversationKey(generateGuestConversationKey())).toBe(
            true
        );
    });
});

describe('isGuestConversationKey', () => {
    it.each([
        ['22자 base64url', 'AAAAAAAAAAAAAAAAAAAAAA', true],
        ['하이픈·밑줄 허용', 'a-b_c-d_e-f_g-h_i-j_kk', true],
        ['21자', 'AAAAAAAAAAAAAAAAAAAAA', false],
        ['23자', 'AAAAAAAAAAAAAAAAAAAAAAA', false],
        ['허용 밖 문자', 'AAAAAAAAAAAAAAAAAAAAA=', false],
        ['공백 포함', 'AAAAAAAAAAAAAAAAAAAAA ', false],
        ['빈 문자열', '', false],
        ['null', null, false],
        ['숫자', 12345678901234567890, false],
    ])('%s -> %s', (_label, value, expected) => {
        expect(isGuestConversationKey(value)).toBe(expected);
    });
});
