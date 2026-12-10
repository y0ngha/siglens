import { render, screen } from '@testing-library/react';
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { makeTransaction } from '@/entities/investor-flows/__tests__/fixtures/flowsFixtures';
import { koMessage } from '@/shared/test-utils/koMessage';
import { OutsideWindowGroup } from '../../../ui/insider/OutsideWindowGroup';

describe('OutsideWindowGroup', () => {
    it('제목·요약에 세지 않는다는 안내·거래 목록을 함께 보인다', () => {
        render(
            <OutsideWindowGroup
                title="점수 창 시작(2026-07-19) 전 거래"
                rows={[makeTransaction({ name: 'Fixture Director A' })]}
            />
        );
        expect(
            screen.getByRole('heading', {
                name: '점수 창 시작(2026-07-19) 전 거래',
            })
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('widgets.investor-flows.insider.outsideWindowNote')
            )
        ).toBeInTheDocument();
        expect(
            screen.getAllByText('Fixture Director A').length
        ).toBeGreaterThan(0);
    });

    it('제목을 표 캡션으로도 쓴다', () => {
        render(
            <OutsideWindowGroup
                title="점수 창 종료 후 거래"
                rows={[makeTransaction()]}
            />
        );
        expect(
            screen.getByRole('table', { name: '점수 창 종료 후 거래' })
        ).toBeInTheDocument();
    });
});
