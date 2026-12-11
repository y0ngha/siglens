import { describe, expect, it } from 'vitest';
import {
    MARKET_ISSUES_PATH,
    isValidIssueSlug,
    marketIssuePath,
    marketIssuesMonthPath,
} from '../lib/issuePaths';

describe('marketIssuePath', () => {
    it('이슈 주소는 /market/issues/{slug}다', () => {
        expect(MARKET_ISSUES_PATH).toBe('/market/issues');
        expect(marketIssuePath('us-ppi-2026-11-20261210')).toBe(
            '/market/issues/us-ppi-2026-11-20261210'
        );
    });
});

describe('isValidIssueSlug', () => {
    it.each([
        'us-ppi-2026-11-20261210',
        'issue-1a2b3c4d-20261210',
        'fomc-dec-rate-decision-20261210-2',
    ])('%s는 유효하다', slug => {
        expect(isValidIssueSlug(slug)).toBe(true);
    });

    it.each([
        ['빈 문자열', ''],
        ['대문자', 'Fomc-20261210'],
        ['밑줄', 'fomc_20261210'],
        ['점', 'fomc.20261210'],
        ['슬래시', 'a/b'],
        ['앞 하이픈', '-fomc'],
        ['연속 하이픈', 'fomc--x'],
        ['한글', '금리-20261210'],
        ['너무 긴 값', `a${'-b'.repeat(60)}`],
    ])('%s은 DB를 읽기 전에 거른다', (_label, slug) => {
        expect(isValidIssueSlug(slug)).toBe(false);
    });
});

describe('marketIssuesMonthPath', () => {
    it('월별 보관함은 /market/issues/{연}/{두 자리 월}이다', () => {
        expect(marketIssuesMonthPath({ year: 2026, month: 12 })).toBe(
            '/market/issues/2026/12'
        );
        expect(marketIssuesMonthPath({ year: 2027, month: 3 })).toBe(
            '/market/issues/2027/03'
        );
    });
});
