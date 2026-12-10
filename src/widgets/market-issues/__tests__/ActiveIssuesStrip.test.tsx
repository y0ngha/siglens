import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
    issueRecord,
    unbriefedIssueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import { toActiveSummary } from '@/entities/market-issue/lib/issueSummaries';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import en from '../../../../messages/en.json';
import ko from '../../../../messages/ko.json';
import { ActiveIssuesStrip } from '../ActiveIssuesStrip';

const copy = ko.widgets['market-issues'].strip;

function summaries(count: number) {
    return Array.from({ length: count }, (_, i) =>
        toActiveSummary(
            issueRecord({
                slug: `issue-${i + 1}-20261210`,
                titleKo: `이슈 제목 ${i + 1}`,
                summaryKo: `첫 문장 ${i + 1}이에요. 둘째 문장이에요.\n둘째 줄이에요.`,
            })
        )
    ).flatMap(summary => (summary === null ? [] : [summary]));
}

describe('ActiveIssuesStrip', () => {
    it('이슈마다 제목, 요약의 첫 문장, 이슈 페이지 링크를 서버 HTML에 낸다', () => {
        renderWithIntl(
            <ActiveIssuesStrip issues={summaries(2)} variant="card" />
        );

        const links = screen.getAllByRole('link');
        expect(links.map(link => link.getAttribute('href'))).toEqual([
            '/market/issues/issue-1-20261210',
            '/market/issues/issue-2-20261210',
        ]);
        expect(
            within(links[0] as HTMLElement).getByText('이슈 제목 1')
        ).toBeInTheDocument();
        expect(
            within(links[0] as HTMLElement).getByText('첫 문장 1이에요.')
        ).toBeInTheDocument();
        // 둘째 문장 이후는 띠에 싣지 않는다.
        expect(screen.queryByText(/둘째 문장/)).not.toBeInTheDocument();
    });

    it('이슈가 없으면 아무것도 그리지 않는다 — 제목도 빈 상자도 없다', () => {
        const { container } = renderWithIntl(
            <ActiveIssuesStrip issues={[]} variant="card" />
        );

        expect(container).toBeEmptyDOMElement();
    });

    it('3건을 넘겨 받아도 3건까지만 그린다', () => {
        renderWithIntl(
            <ActiveIssuesStrip issues={summaries(5)} variant="card" />
        );

        expect(screen.getAllByRole('link')).toHaveLength(3);
    });

    it('제목과 요약은 한국어 원문이라 lang="ko"를 달고, 머리말은 화면 로케일을 따른다', () => {
        renderWithIntl(
            <ActiveIssuesStrip issues={summaries(1)} variant="card" />,
            { locale: 'en' }
        );

        expect(
            screen.getByRole('heading', {
                name: en.widgets['market-issues'].strip.heading,
            })
        ).toBeInTheDocument();
        expect(screen.getByText('이슈 제목 1')).toHaveAttribute('lang', 'ko');
        expect(screen.getByText('첫 문장 1이에요.')).toHaveAttribute(
            'lang',
            'ko'
        );
    });

    it('heading을 넘기면 그 문구를 쓰고, 안 넘기면 기본 머리말을 쓴다', () => {
        const { unmount } = renderWithIntl(
            <ActiveIssuesStrip
                issues={summaries(1)}
                variant="card"
                heading="이날 주목받은 이슈"
            />
        );
        expect(
            screen.getByRole('heading', { name: '이날 주목받은 이슈' })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('heading', { name: copy.heading })
        ).not.toBeInTheDocument();
        unmount();

        renderWithIntl(
            <ActiveIssuesStrip issues={summaries(1)} variant="card" />
        );
        expect(
            screen.getByRole('heading', { name: copy.heading })
        ).toBeInTheDocument();
    });

    it('제목 단계와 id를 호출부가 정한다(홈은 h3, 한 화면에서 id가 겹치지 않는다)', () => {
        renderWithIntl(
            <ActiveIssuesStrip
                issues={summaries(1)}
                variant="embedded"
                headingLevel="h3"
                headingId="home-active-issues-heading"
            />
        );

        const heading = screen.getByRole('heading', {
            level: 3,
            name: copy.heading,
        });
        expect(heading).toHaveAttribute('id', 'home-active-issues-heading');
        expect(
            screen.getByRole('region', { name: copy.heading })
        ).toBeInTheDocument();
    });

    it('embedded는 카드 안의 카드를 만들지 않는다(표면 클래스 없음), card는 카드 표면이다', () => {
        const { container, rerender } = renderWithIntl(
            <ActiveIssuesStrip issues={summaries(1)} variant="embedded" />
        );
        expect(container.querySelector('section')?.className).not.toContain(
            'surface-raised'
        );

        rerender(<ActiveIssuesStrip issues={summaries(1)} variant="card" />);
        expect(container.querySelector('section')?.className).toContain(
            'surface-raised'
        );
    });

    it('머리말은 제목 한 줄이다: 같은 말을 되풀이하는 머리글(eyebrow)이 없다(UW-4)', () => {
        const { container } = renderWithIntl(
            <ActiveIssuesStrip issues={summaries(1)} variant="card" />
        );

        expect(Object.keys(copy)).toEqual(['heading']);
        expect(container.querySelector('section > p')).toBeNull();
        expect(screen.getAllByRole('heading')).toHaveLength(1);
    });

    it('채움 버튼을 두지 않는다 — 링크 행뿐이다', () => {
        const { container } = renderWithIntl(
            <ActiveIssuesStrip issues={summaries(3)} variant="card" />
        );

        expect(container.querySelector('button')).toBeNull();
    });

    it('미검증 이슈는 요약이 없어 띠 입력이 될 수 없다(요약 없는 행은 만들어지지 않는다)', () => {
        expect(toActiveSummary(unbriefedIssueRecord())).toBeNull();
    });
});
