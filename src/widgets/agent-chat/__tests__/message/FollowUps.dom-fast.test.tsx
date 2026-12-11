import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import ko from '../../../../../messages/ko.json';
import { FollowUps } from '../../message/FollowUps';

function renderFollowUps(items: string[]) {
    return render(
        <NextIntlClientProvider
            locale="ko"
            messages={{ widgets: { 'agent-chat': ko.widgets['agent-chat'] } }}
        >
            <FollowUps items={items} onPick={() => {}} />
        </NextIntlClientProvider>
    );
}

describe('FollowUps', () => {
    it('칩 목록에 data-follow-ups 표시를 붙인다(맨 아래로 버튼이 칩을 가리지 않게 찾는 표시)', () => {
        const { container } = renderFollowUps(['12월 CPI 예상 자세히']);

        expect(container.querySelector('[data-follow-ups]')).not.toBeNull();
        expect(
            screen.getByRole('button', { name: /12월 CPI 예상 자세히/ })
        ).toBeInTheDocument();
    });

    it('칩이 없으면 아무것도 그리지 않는다', () => {
        const { container } = renderFollowUps([]);

        expect(container.querySelector('[data-follow-ups]')).toBeNull();
    });
});
