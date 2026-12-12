import { describe, expect, it } from 'vitest';
import { PRIVACY_POLICY_V17_EFFECTIVE_AT } from '@/shared/config/privacyPolicyV17';
import { LOCALES, type Locale } from '@/shared/i18n/locales';
import { readPrivacyPolicy } from './support/privacyPolicyFiles';

/**
 * 종목별 알림 선택(`mail_alert_topics.options`)의 저장이 개인정보처리방침이 적은 문구와 코드가 같은지 본다
 * (CONVENTIONS.md#CS-14). 시행일 코드 상수(`PRIVACY_POLICY_V17_EFFECTIVE_AT`)를 방침 v17 원문의 시행일에 묶고,
 * 네 로케일 방침이 같은 날짜를 "알림 항목" 문장 안에 적었는지 본다.
 */
const VERSION = 17;
const readPolicy = (locale: Locale): string =>
    readPrivacyPolicy(VERSION, locale);

/** 시행일(KST)을 방침이 쓰는 로케일별 표기로. */
function formatEffectiveDate(locale: Locale): string {
    const kst = new Date(
        Date.parse(PRIVACY_POLICY_V17_EFFECTIVE_AT) + 9 * 3_600_000
    );
    const [y, m, d] = [
        kst.getUTCFullYear(),
        kst.getUTCMonth() + 1,
        kst.getUTCDate(),
    ];
    if (locale === 'en') {
        const month = new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-US', {
            month: 'long',
            timeZone: 'UTC',
        });
        return `${month} ${d}, ${y}`;
    }
    return locale === 'ko' ? `${y}년 ${m}월 ${d}일` : `${y}年${m}月${d}日`;
}

/** 시행일을 적은 말(알림 항목 문장 안). */
const PHRASES: Record<Locale, string> = {
    ko: '2026년 12월 12일부터 저장합니다',
    en: 'stored from December 12, 2026',
    ja: '2026年12月12日から保存します',
    zh: '自2026年12月12日起保存',
};

describe('종목별 알림 선택 저장 시행일', () => {
    it('코드 상수는 방침 v17 원문의 시행일과 같다(코드가 방침보다 먼저 켜지지 않는다)', () => {
        const match = /^effectiveDate:\s*(\S+)\s*$/m.exec(readPolicy('ko'));

        expect(match?.[1]).toBeDefined();
        expect(Date.parse(PRIVACY_POLICY_V17_EFFECTIVE_AT)).toBe(
            Date.parse(match?.[1] ?? '')
        );
    });

    it.each(LOCALES)(
        '%s 방침이 같은 날짜를 알림 항목 문장에 적는다',
        locale => {
            const policy = readPolicy(locale);

            expect(policy).toContain(formatEffectiveDate(locale));
            expect(policy).toContain(PHRASES[locale]);
        }
    );
});
