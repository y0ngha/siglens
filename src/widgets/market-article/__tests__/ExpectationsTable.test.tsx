import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ExpectationsTable } from '../ui/ExpectationsTable';

const LABELS = {
    caption: '시장 기대',
    subject: '대상',
    source: '출처',
    outlook: '전망',
};

describe('ExpectationsTable', () => {
    it('대상, 출처, 결과별 확률을 한 줄씩 그린다', () => {
        render(
            <ExpectationsTable
                labels={LABELS}
                rows={[
                    {
                        id: 'a',
                        subject: '1월 27일 FOMC 금리 결정',
                        source: '금리 선물',
                        reflection: '대부분 가격에 반영됐어요',
                        outcomes: ['동결 80%', '25bp 인하 20%'],
                    },
                ]}
            />
        );

        const row = screen.getByRole('row', { name: /FOMC/ });
        expect(within(row).getByText('금리 선물')).toBeInTheDocument();
        expect(
            within(row).getByText('대부분 가격에 반영됐어요')
        ).toBeInTheDocument();
        expect(within(row).getByText('동결 80%')).toBeInTheDocument();
        expect(within(row).getByText('25bp 인하 20%')).toBeInTheDocument();
    });

    it('판정이 null이면 판정 문구를 그리지 않는다', () => {
        render(
            <ExpectationsTable
                labels={LABELS}
                rows={[
                    {
                        id: 'b',
                        subject: '소비자물가',
                        source: '예측시장 참가자 전망',
                        reflection: null,
                        outcomes: ['0.3% 초과 30%'],
                    },
                ]}
            />
        );

        expect(screen.queryByText(/반영/)).not.toBeInTheDocument();
    });
});
