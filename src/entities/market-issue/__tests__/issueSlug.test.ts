import { describe, expect, it } from 'vitest';
import {
    issueSlug,
    resolveIssueSlug,
    toAsciiKebab,
    uniqueIssueSlug,
} from '../lib/issueSlug';

const FIRST_SEEN = new Date('2026-12-10T03:20:00Z'); // KST 12:20

describe('toAsciiKebab', () => {
    it('대문자·기호를 kebab-case로 바꾸고 양끝 하이픈을 지운다', () => {
        expect(toAsciiKebab('  FOMC Rate_Cut!! ')).toBe('fomc-rate-cut');
    });

    it('쓸 수 있는 글자가 없으면 빈 문자열이다', () => {
        expect(toAsciiKebab('연준 금리 인하')).toBe('');
    });
});

describe('issueSlug', () => {
    it('사건 키와 첫 기사 날짜(KST)로 만든다', () => {
        expect(
            issueSlug({
                eventKey: 'fomc-dec-rate-decision',
                titleKo: '연준 12월 금리 결정',
                firstSeen: FIRST_SEEN,
            })
        ).toBe('fomc-dec-rate-decision-20261210');
    });

    it('UTC로는 전날이어도 KST 날짜를 쓴다', () => {
        expect(
            issueSlug({
                eventKey: 'us-gov-shutdown',
                titleKo: 't',
                firstSeen: new Date('2026-12-09T16:00:00Z'),
            })
        ).toBe('us-gov-shutdown-20261210');
    });

    it('사건 키가 없으면 제목 해시로 안정적인 ASCII 슬러그를 만든다', () => {
        const input = {
            eventKey: null,
            titleKo: '미국 정부 셧다운 우려로 증시 급락',
            firstSeen: FIRST_SEEN,
        };
        const slug = issueSlug(input);
        expect(slug).toMatch(/^issue-[0-9a-f]{8}-20261210$/);
        expect(issueSlug({ ...input })).toBe(slug);
        expect(issueSlug({ ...input, titleKo: '다른 제목' })).not.toBe(slug);
    });

    it('사건 키가 한글뿐이면 제목 해시로 떨어진다', () => {
        expect(
            issueSlug({
                eventKey: '연준',
                titleKo: '제목',
                firstSeen: FIRST_SEEN,
            })
        ).toMatch(/^issue-[0-9a-f]{8}-20261210$/);
    });

    it('긴 사건 키는 60자로 자르고 끝 하이픈을 남기지 않는다', () => {
        const slug = issueSlug({
            eventKey: `${'a'.repeat(59)}-bbb`,
            titleKo: 't',
            firstSeen: FIRST_SEEN,
        });
        expect(slug).toBe(`${'a'.repeat(59)}-20261210`);
    });
});

describe('uniqueIssueSlug', () => {
    it('비어 있으면 그대로 돌려준다', () => {
        expect(uniqueIssueSlug('a-20261210', new Set())).toBe('a-20261210');
    });

    it('겹치면 비어 있는 첫 번호를 붙인다', () => {
        expect(
            uniqueIssueSlug(
                'a-20261210',
                new Set(['a-20261210', 'a-20261210-2'])
            )
        ).toBe('a-20261210-3');
    });
});

describe('resolveIssueSlug', () => {
    const input = {
        eventKey: 'fomc-dec-rate-decision',
        titleKo: '연준 12월 금리 결정',
        firstSeen: FIRST_SEEN,
    };
    const stored = 'fomc-dec-rate-decision-20261210';

    it('새 이슈는 계산한 슬러그를 쓰고 남의 슬러그와 겹치면 번호를 붙인다', () => {
        expect(
            resolveIssueSlug({ ...input, existing: null, taken: new Set() })
        ).toBe(stored);
        expect(
            resolveIssueSlug({
                ...input,
                existing: null,
                taken: new Set([stored]),
            })
        ).toBe(`${stored}-2`);
    });

    it('기존 이슈를 다시 쓰면(재시도) 자기 슬러그가 taken에 있어도 -2를 만들지 않는다', () => {
        expect(
            resolveIssueSlug({
                ...input,
                existing: { slug: stored },
                taken: new Set([stored]),
            })
        ).toBe(stored);
    });

    it('기존 이슈는 새 입력의 firstSeen·사건 키가 달라져도 저장된 슬러그를 쓴다', () => {
        expect(
            resolveIssueSlug({
                ...input,
                eventKey: 'other-key',
                firstSeen: new Date('2026-12-12T03:00:00Z'),
                existing: { slug: stored },
                taken: new Set([stored]),
            })
        ).toBe(stored);
    });
});
