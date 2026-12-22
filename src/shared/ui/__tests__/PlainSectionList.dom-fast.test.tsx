import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PlainSectionList, type PlainSection } from '../PlainSectionList';

const SECTIONS: readonly PlainSection[] = [
    {
        id: 'chart',
        title: '차트',
        paragraphs: [
            '12월 21일 종가 기준 애플 주가는 342.01달러입니다. 뚜렷한 방향이 없습니다. 거래량은 많지 않습니다.',
            '위쪽에는 345.63달러가 있습니다.',
        ],
    },
    {
        id: 'news',
        title: '뉴스',
        paragraphs: [
            '좋은 소식과 나쁜 소식이 함께 나왔습니다. 매출은 사상 최대입니다.',
        ],
    },
    { id: 'overall', title: '종합', paragraphs: ['방향은 중립에 가깝습니다.'] },
];

const rowOf = (title: string): HTMLElement => {
    const row = screen.getByRole('heading', { name: title, level: 3 });
    const item = row.closest('li');
    if (item === null) throw new Error(`no row for ${title}`);
    return item;
};

describe('PlainSectionList', () => {
    it('주제마다 제목과 첫 문장을 보이고 나머지는 접어 둔다', () => {
        render(<PlainSectionList sections={SECTIONS} />);

        const news = rowOf('뉴스');
        const summary = news.querySelector('summary');
        expect(summary).toHaveTextContent(
            '좋은 소식과 나쁜 소식이 함께 나왔습니다.'
        );
        expect(summary).not.toHaveTextContent('매출은 사상 최대입니다.');
        expect(news.querySelector('details')).not.toHaveAttribute('open');
        // 접힌 글도 HTML에 남아 검색 엔진과 페이지 안 찾기가 읽는다.
        expect(
            within(news).getByText('매출은 사상 최대입니다.')
        ).toBeInTheDocument();
    });

    it('접힌 주제의 제목도 제목으로 건너뛸 수 있게 summary 밖에 둔다', () => {
        render(<PlainSectionList sections={SECTIONS} />);

        for (const { title } of SECTIONS) {
            const heading = screen.getByRole('heading', {
                name: title,
                level: 3,
            });
            expect(heading.closest('summary')).toBeNull();
        }
    });

    it('첫 주제는 기준 가격 다음 문장까지 보인다', () => {
        render(<PlainSectionList sections={SECTIONS} />);

        const chart = rowOf('차트');
        const summary = chart.querySelector('summary');
        expect(summary).toHaveTextContent(
            '애플 주가는 342.01달러입니다. 뚜렷한 방향이 없습니다.'
        );
        expect(summary).not.toHaveTextContent('거래량은 많지 않습니다.');
        // 첫 문단에서 떼고 남은 문장이 다음 문단보다 앞에 온다.
        expect(
            [...chart.querySelectorAll('details p')].map(p => p.textContent)
        ).toEqual([
            '거래량은 많지 않습니다.',
            '위쪽에는 345.63달러가 있습니다.',
        ]);
    });

    it('한 문장뿐인 주제는 펼칠 것이 없으므로 접는 모양을 만들지 않는다', () => {
        render(<PlainSectionList sections={SECTIONS} />);

        const overall = rowOf('종합');
        expect(overall.querySelector('details')).toBeNull();
        expect(overall).toHaveTextContent('방향은 중립에 가깝습니다.');
    });
});
