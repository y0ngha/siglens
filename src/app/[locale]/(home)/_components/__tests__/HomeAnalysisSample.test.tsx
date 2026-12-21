import { screen } from '@testing-library/react';
import { formatAnalyzedAt } from '@/shared/lib/formatAnalyzedAt';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import ko from '../../../../../../messages/ko.json';
import type { HomeAnalysisSample as HomeAnalysisSampleData } from '../../_lib/loadHomeAnalysisSample';
import { HomeAnalysisSample } from '../HomeAnalysisSample';

const c = ko.app.home.analysisSample;
const ANALYZED_AT = '2026-12-19T21:30:00.000Z';

function sample(
    overrides: Partial<HomeAnalysisSampleData> = {}
): HomeAnalysisSampleData {
    return {
        symbol: 'MSFT',
        model: {
            trend: 'bearish',
            resistance: { kind: 'none' },
            support: { kind: 'none' },
            invalidation: null,
            isPlanVoid: false,
        },
        summary: '내림세가 이어지고 있어요.',
        analyzedAt: ANALYZED_AT,
        ...overrides,
    };
}

function renderSample(data = sample()) {
    return renderWithIntl(<HomeAnalysisSample sample={data} name="마소" />);
}

describe('HomeAnalysisSample', () => {
    it('종목 이름이 든 제목과 판정 한 줄(종목 화면과 같은 추세 헤드라인)을 그린다', () => {
        renderSample();

        expect(
            screen.getByRole('heading', {
                level: 2,
                name: c.heading.replace('{v0}', '마소'),
            })
        ).toBeInTheDocument();
        expect(
            screen.getByText(ko.shared.enumLabel.trend.bearish)
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                ko.widgets.analysis.conclusion.trendHeadline.match(
                    /<prefix>(.*)<\/prefix>/
                )?.[1] ?? ''
            )
        ).toBeInTheDocument();
    });

    it('요약 한 문장과 분석 시각을 그린다', () => {
        renderSample();

        expect(
            screen.getByText('내림세가 이어지고 있어요.')
        ).toBeInTheDocument();
        const time = defined(document.querySelector('time'));
        expect(time).toHaveAttribute('dateTime', ANALYZED_AT);
        expect(time).toHaveTextContent(formatAnalyzedAt(ANALYZED_AT));
    });

    it('"{이름} 가격대 보기" 링크가 그 종목 화면으로 간다', () => {
        renderSample();

        expect(
            screen.getByRole('link', {
                name: new RegExp(c.link.replace('{v0}', '마소')),
            })
        ).toHaveAttribute('href', '/MSFT');
    });

    it('가격과 "회원 전용"을 그리지 않는다', () => {
        const { container } = renderSample();

        expect(container.textContent).not.toMatch(/\$|\d+\.\d{2}/);
        expect(container.textContent).not.toContain(
            ko.widgets.analysis.conclusion.locked
        );
        expect(
            screen.queryByText(ko.widgets.analysis.conclusion.resistance)
        ).toBeNull();
    });

    it('요약과 분석 시각이 없으면 그 줄만 뺀다', () => {
        const { container } = renderSample(
            sample({ summary: null, analyzedAt: null })
        );

        expect(container.querySelector('time')).toBeNull();
        expect(screen.queryByText('내림세가 이어지고 있어요.')).toBeNull();
        expect(screen.getByRole('link')).toHaveAttribute('href', '/MSFT');
        // 요약이 없으면 빈 문단도 두지 않는다(판정 한 줄만 남는다).
        expect(container.querySelectorAll('p')).toHaveLength(1);
    });
});

function defined<T>(value: T | null | undefined): T {
    if (value === null || value === undefined) throw new Error('missing');
    return value;
}
