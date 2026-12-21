import { describe, expect, it } from 'vitest';
import {
    MARKET_ISSUES_PATH,
    isValidIssueSlug,
    issueListPathOf,
    marketIssuePath,
    marketIssuesMarketPath,
    marketIssuesMonthPath,
} from '../lib/issuePaths';
import { issueSlug } from '../lib/issueSlug';

describe('marketIssuePath', () => {
    it('이슈 주소는 /market/issues/{slug}다', () => {
        expect(MARKET_ISSUES_PATH).toBe('/market/issues');
        expect(marketIssuePath('us-ppi-2026-11-20261210')).toBe(
            '/market/issues/us-ppi-2026-11-20261210'
        );
    });
});

describe('issueListPathOf', () => {
    it('한국 이슈는 한국 목록이 켜져 있을 때만 한국 목록으로 가고, 꺼져 있으면(없는 주소) 미국 목록이다', () => {
        expect(issueListPathOf('kr', true)).toBe('/market/issues/kr');
        expect(issueListPathOf('kr', false)).toBe('/market/issues');
    });

    it('미국 이슈와 모르는 시장 값은 미국 목록이다', () => {
        expect(issueListPathOf('us', true)).toBe('/market/issues');
        expect(issueListPathOf('jp', true)).toBe('/market/issues');
    });
});

describe('marketIssuesMarketPath', () => {
    it('미국 탭은 기존 인덱스 주소 그대로이고 한국 탭만 /kr이다', () => {
        expect(marketIssuesMarketPath('us')).toBe('/market/issues');
        expect(marketIssuesMarketPath('kr')).toBe('/market/issues/kr');
    });

    it('이슈 슬러그는 날짜가 붙어 한국 탭 세그먼트(kr)와 겹치지 않는다', () => {
        const slug = issueSlug({
            eventKey: 'kr',
            titleKo: '한국',
            firstSeen: new Date('2026-12-10T00:00:00Z'),
        });

        expect(slug).toBe('kr-20261210');
        expect(slug).not.toBe('kr');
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
