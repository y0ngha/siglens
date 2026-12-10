import { screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ko from '../../../../messages/ko.json';
import { MarketIssueUnavailablePage } from '../MarketIssueUnavailablePage';

const t = ko.views['market-issues'];

describe('MarketIssueUnavailablePage', () => {
    it('상태 한 문장과 나갈 링크 하나로 끝난다', async () => {
        const tree = await MarketIssueUnavailablePage();
        renderWithIntl((await resolveAsyncServerTree(tree)) as ReactElement);

        expect(screen.getByText(t.unavailable)).toBeInTheDocument();
        const links = screen.getAllByRole('link');
        expect(links).toHaveLength(1);
        expect(links[0]).toHaveAttribute('href', '/market');
    });
});
