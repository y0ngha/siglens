import { fireEvent, render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { MODULE_LOAD_TIMEOUT_MS } from '@/shared/test-utils/testTimeouts';
import type { NoticeDialogBodyProps } from '../ui/dialog/NoticeDialogBody';
import { NoticeDialogBody } from '../ui/dialog/NoticeDialogBody';

type BodyNotice = NoticeDialogBodyProps['notice'];

function bodyNotice(overrides: Partial<BodyNotice> = {}): BodyNotice {
    return {
        body: '**굵은 안내** 입니다.',
        createdAt: new Date(2026, 2, 9),
        linkUrl: null,
        linkLabel: null,
        ...overrides,
    };
}

describe('NoticeDialogBody', () => {
    // 마크다운 렌더러는 지연 청크다 — 첫 적재 비용을 단언 본문의 기본 타임아웃에서 뺀다.
    beforeAll(async () => {
        await import('@/shared/ui/MarkdownText');
    }, MODULE_LOAD_TIMEOUT_MS);

    it('작성일과 마크다운 본문을 키보드로 스크롤 가능한 영역에 그린다', async () => {
        render(<NoticeDialogBody notice={bodyNotice()} />);
        const region = screen.getByRole('region', {
            name: koMessage('widgets.notice-popup.NoticePopup.ca2829'),
        });
        expect(region).toHaveAttribute('tabindex', '0');
        expect(screen.getByText('2026.03.09 작성')).toBeInTheDocument();
        expect(await screen.findByText('굵은 안내')).toBeInTheDocument();
    });

    it('URL이 없으면 링크를 그리지 않는다', async () => {
        render(<NoticeDialogBody notice={bodyNotice()} />);
        await screen.findByText('굵은 안내');
        expect(screen.queryByRole('link')).toBeNull();
    });

    it('라벨이 있으면 라벨로 새 탭 링크를 그린다', async () => {
        render(
            <NoticeDialogBody
                notice={bodyNotice({
                    linkUrl: 'https://siglens.io/guide',
                    linkLabel: '가이드 보기',
                })}
            />
        );
        const link = await screen.findByRole('link', { name: '가이드 보기' });
        expect(link).toHaveAttribute('href', 'https://siglens.io/guide');
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('같은 사이트 경로는 지금 탭에서 여는 링크로 그린다', async () => {
        render(
            <NoticeDialogBody
                notice={bodyNotice({
                    linkUrl: '/market',
                    linkLabel: '시장 보기',
                })}
            />
        );
        const link = await screen.findByRole('link', { name: '시장 보기' });
        expect(link).toHaveAttribute('href', '/market');
        expect(link).not.toHaveAttribute('target');
        expect(link).toHaveClass('min-h-11');
    });

    it('같은 사이트 링크를 누르면 onNavigate를 불러 공지를 본 것으로 처리한다', async () => {
        const onNavigate = vi.fn();
        render(
            <NoticeDialogBody
                notice={bodyNotice({
                    linkUrl: '/market',
                    linkLabel: '시장 보기',
                })}
                onNavigate={onNavigate}
            />
        );
        fireEvent.click(await screen.findByRole('link', { name: '시장 보기' }));
        expect(onNavigate).toHaveBeenCalledTimes(1);
    });

    it('외부 링크는 새 탭으로 열고 공지를 닫지 않는다', async () => {
        const onNavigate = vi.fn();
        render(
            <NoticeDialogBody
                notice={bodyNotice({
                    linkUrl: 'https://siglens.io/guide',
                    linkLabel: '가이드 보기',
                })}
                onNavigate={onNavigate}
            />
        );
        const link = await screen.findByRole('link', { name: '가이드 보기' });
        link.addEventListener('click', e => e.preventDefault());
        fireEvent.click(link);
        expect(onNavigate).not.toHaveBeenCalled();
    });

    it('라벨이 빈 문자열이면 URL을 링크 이름으로 쓴다', async () => {
        render(
            <NoticeDialogBody
                notice={bodyNotice({
                    linkUrl: 'https://siglens.io/blank',
                    linkLabel: '',
                })}
            />
        );
        expect(
            await screen.findByRole('link', {
                name: 'https://siglens.io/blank',
            })
        ).toBeInTheDocument();
    });

    it('http(s)가 아닌 URL은 링크를 그리지 않는다', async () => {
        render(
            <NoticeDialogBody
                notice={bodyNotice({
                    linkUrl: 'javascript:alert(1)',
                    linkLabel: '클릭',
                })}
            />
        );
        await screen.findByText('굵은 안내');
        expect(screen.queryByRole('link')).toBeNull();
    });
});
