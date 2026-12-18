import { describe, expect, it } from 'vitest';
import { GUEST_CHAT_STORE_KEY } from '@/features/agent-chat/lib/guestChatStore';
import {
    GUEST_CHAT_RESUME_EFFECTIVE_AT,
    GUEST_CHAT_RESUME_WINDOW_MS,
} from '@/shared/config/guestChatResume';
import { PRIVACY_POLICY_V18_EFFECTIVE_AT } from '@/shared/config/privacyPolicyV18';
import { MS_PER_HOUR } from '@/shared/config/time';
import { LOCALES, type Locale } from '@/shared/i18n/locales';
import { defined } from '@/shared/test-utils/defined';
import { readPrivacyPolicy } from './support/privacyPolicyFiles';

/**
 * 끊긴 답 이어 받기(비회원 브라우저 저장 `siglens_ai_guest_chat`)가 방침 v18이 적은 것과 같은지 본다
 * (CONVENTIONS.md#CS-14). 코드가 방침보다 먼저 켜지지 않게 시행일을 상수로 묶고, 방침이 적은 저장 항목 이름·보관
 * 시간·"새 대화" 삭제·서버로 보내지 않는 것을 로케일마다 본다.
 */
const VERSION = 18;

interface Phrases {
    readonly effectiveDate: string;
    readonly window: string;
    readonly newChat: string;
    readonly notSent: string;
    readonly notLinked: string;
}

const PHRASES: Record<Locale, Phrases> = {
    ko: {
        effectiveDate: '2026년 12월 19일부터',
        window: '24시간',
        newChat: '"새 대화"를 누르면',
        notSent: '질문과 시각은 서버로 전송되지 않습니다',
        notLinked: '비회원 식별 쿠키와 연결하지 않습니다',
    },
    en: {
        effectiveDate: 'From December 19, 2026',
        window: '24 hours',
        newChat: 'when "New chat" is pressed',
        notSent: 'the question and times are not sent to the server',
        notLinked: 'not linked to the non-member identification cookie',
    },
    ja: {
        effectiveDate: '2026年12月19日から',
        window: '24時間',
        newChat: '「新しい会話」を押すと',
        notSent: '質問と日時はサーバーに送信されません',
        notLinked: '非会員識別クッキーとは結び付けません',
    },
    zh: {
        effectiveDate: '自2026年12月19日起',
        window: '24小时',
        newChat: '点击"新对话"时',
        notSent: '问题和时间不会发送到服务器',
        notLinked: '不与非会员识别Cookie关联',
    },
};

const storeBullet = (policy: string): string =>
    policy
        .split('\n')
        .find(line => line.startsWith(`- **${GUEST_CHAT_STORE_KEY}**`)) ?? '';

describe('비회원 대화 이어 받기 ↔ 개인정보처리방침 v18', () => {
    it('시행일 상수가 방침 원문의 시행일과 같고, 기능은 그 시각부터 켜진다', () => {
        const match = /^effectiveDate:\s*(\S+)\s*$/m.exec(
            readPrivacyPolicy(VERSION, 'ko')
        );
        expect(Date.parse(PRIVACY_POLICY_V18_EFFECTIVE_AT)).toBe(
            Date.parse(defined(match?.[1]))
        );
        expect(GUEST_CHAT_RESUME_EFFECTIVE_AT).toBe(
            PRIVACY_POLICY_V18_EFFECTIVE_AT
        );
    });

    it('보관 시간 상수가 방침의 24시간과 같다', () => {
        expect(GUEST_CHAT_RESUME_WINDOW_MS).toBe(24 * MS_PER_HOUR);
    });

    it.each(LOCALES)('%s: 7항이 저장 항목과 그 한계를 적는다', locale => {
        const policy = readPrivacyPolicy(VERSION, locale);
        const phrases = PHRASES[locale];
        const bullet = storeBullet(policy);
        expect(bullet).not.toBe('');
        for (const phrase of [
            phrases.window,
            phrases.newChat,
            phrases.notSent,
            phrases.notLinked,
        ])
            expect(bullet).toContain(phrase);
        expect(policy).toContain(phrases.effectiveDate);
    });
});
