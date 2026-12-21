import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OverlayPopularPreview } from '@/features/ticker-search/ui/search-overlay/OverlayPopularPreview';
import { koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';

const SHOW_ALL = koMessage('features.ticker-search.search.popularAll');

describe('OverlayPopularPreview', () => {
    it('onShowAll이 있으면 "전체 보기" 버튼을 두고, 누르면 그 콜백을 부른다', async () => {
        const onShowAll = vi.fn();
        renderWithIntl(
            <OverlayPopularPreview
                onSelect={vi.fn()}
                addMode={null}
                onShowAll={onShowAll}
            />
        );

        await userEvent.click(screen.getByRole('button', { name: SHOW_ALL }));
        expect(onShowAll).toHaveBeenCalledTimes(1);
    });

    it('onShowAll이 null이면(담기 모드) "전체 보기"를 두지 않는다', () => {
        renderWithIntl(
            <OverlayPopularPreview
                onSelect={vi.fn()}
                addMode={null}
                onShowAll={null}
            />
        );

        expect(screen.queryByRole('button', { name: SHOW_ALL })).toBeNull();
    });
});
