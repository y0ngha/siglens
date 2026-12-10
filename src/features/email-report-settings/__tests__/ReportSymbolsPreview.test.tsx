vi.mock('@/features/email-report-settings/hooks/useReportSymbolToggle', () => ({
    useReportSymbolToggle: () => ({ pending: false, toggle: vi.fn() }),
}));
vi.mock('@/features/email-report-settings/hooks/useReportSymbolMode', () => ({
    useReportSymbolMode: (_symbol: string, isDetail: boolean) => ({
        checked: isDetail,
        pending: false,
        toggle: vi.fn(),
    }),
}));

import { render, screen, within } from '@testing-library/react';
import {
    REPORT_SYMBOLS_HEADING_ID,
    REPORT_SYMBOLS_PREVIEW_ID,
} from '@/features/email-report-settings/lib/reportSymbolsPreviewIds';
import {
    ReportSymbolsPreview,
    type ReportSymbolsPreviewData,
} from '@/features/email-report-settings/ui/ReportSymbolsPreview';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { koMessage } from '@/shared/test-utils/koMessage';

const DETAIL_LIMIT = 3;
const EXCLUDED_LIMIT = 7;
const EMPTY: ReportSymbolsPreviewData = {
    full: [],
    brief: [],
    excluded: [],
    staleExcluded: [],
};

function show(preview: Partial<ReportSymbolsPreviewData> | null) {
    return render(
        <ReportSymbolsPreview
            detailLimit={DETAIL_LIMIT}
            excludedLimit={EXCLUDED_LIMIT}
            preview={preview === null ? null : { ...EMPTY, ...preview }}
        />
    );
}

describe('ReportSymbolsPreview', () => {
    it('담기는 종목을 상세 먼저, 그다음 요약 순으로 한 줄씩 그리고 줄마다 상세 스위치가 계산된 값을 보인다', () => {
        show({
            full: [
                { symbol: 'AAPL', name: 'Apple' },
                { symbol: '005930.KS', name: null },
            ],
            brief: [{ symbol: 'TSLA', name: 'Tesla' }],
        });

        const rows = screen.getAllByRole('listitem');
        expect(rows.map(row => within(row).getByRole('switch'))).toHaveLength(
            3
        );
        expect(
            screen.getByRole('switch', { name: 'Apple 상세로 받기' })
        ).toBeChecked();
        expect(
            screen.getByRole('switch', { name: '005930.KS 상세로 받기' })
        ).toBeChecked();
        expect(
            screen.getByRole('switch', { name: 'Tesla 상세로 받기' })
        ).not.toBeChecked();
        expect(rows[0]).toHaveTextContent('Apple');
        expect(rows[2]).toHaveTextContent('Tesla');
    });

    it('상세 상한을 넘겨받은 숫자로 한 줄만 안내한다(고르는 규칙은 설명하지 않는다)', () => {
        show({ full: [{ symbol: 'NVDA', name: 'NVIDIA' }] });

        expect(
            screen.getByText(
                `상세는 ${DETAIL_LIMIT}개까지 받을 수 있어요. 나머지는 요약으로 받아요.`
            )
        ).toBeInTheDocument();
        expect(screen.queryByText(/매입 금액/)).not.toBeInTheDocument();
        expect(screen.queryByText(/종목 옆 ✕/)).not.toBeInTheDocument();
    });

    it('이름이 있어도 심볼을 함께 보이고, 줄마다 빼기 버튼이 있다', () => {
        show({
            full: [{ symbol: 'NVDA', name: 'NVIDIA' }],
            brief: [{ symbol: 'TSLA', name: null }],
        });

        expect(screen.getByText('NVIDIA')).toBeInTheDocument();
        expect(screen.getByText('NVDA')).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: 'NVIDIA 리포트에서 빼기' })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: 'TSLA 리포트에서 빼기' })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('group', {
                name: koMessage(
                    'features.email-report-settings.ReportSymbolsPreview.excludedGroup'
                ),
            })
        ).not.toBeInTheDocument();
    });

    it('종목이 하나도 없으면 빈 상태 문구와 종목 검색 링크를 보인다', () => {
        show({});

        expect(
            screen.getByText(
                koMessage(
                    'features.email-report-settings.ReportSymbolsPreview.d406d7'
                )
            )
        ).toBeInTheDocument();
        const link = screen.getByRole('link', { name: /종목 검색하기/ });
        expect(link).toHaveAttribute('href', '/#search');
        LINK_ACTION.split(' ').forEach(token =>
            expect(link).toHaveClass(token)
        );
        expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    });

    it('불러오지 못했으면(null) 안내만 보인다', () => {
        show(null);

        expect(
            screen.getByText(
                koMessage(
                    'features.email-report-settings.ReportSymbolsPreview.2f3e5b'
                )
            )
        ).toBeInTheDocument();
    });

    it('뺀 종목 그룹에는 다시 넣기 버튼이 달린다', () => {
        show({
            full: [{ symbol: 'AAPL', name: 'Apple' }],
            excluded: [{ symbol: 'NVDA', name: 'NVIDIA' }],
        });

        const group = screen.getByRole('group', {
            name: koMessage(
                'features.email-report-settings.ReportSymbolsPreview.excludedGroup'
            ),
        });
        expect(group).toHaveTextContent('NVIDIA');
        expect(
            screen.getByRole('button', { name: 'NVIDIA 리포트에 다시 넣기' })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('button', { name: 'NVIDIA 리포트에서 빼기' })
        ).not.toBeInTheDocument();
        // 뺀 종목은 상세·요약을 고르는 줄이 아니다.
        expect(screen.getAllByRole('switch')).toHaveLength(1);
    });

    it('전부 빼서 담긴 종목이 없어도 뺀 종목은 보이고 빈 상태 문구로 오해하지 않는다', () => {
        show({ excluded: [{ symbol: 'AAPL', name: null }] });

        expect(
            screen.getByText(/리포트에 담을 종목을 모두 뺐어요/)
        ).toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage(
                    'features.email-report-settings.ReportSymbolsPreview.d406d7'
                )
            )
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: 'AAPL 리포트에 다시 넣기' })
        ).toBeInTheDocument();
    });

    it('목록에 남은 뺀 종목이 없으면 지운 종목 기록만 있어도 "모두 뺐어요"가 아니라 빈 상태 문구를 보인다', () => {
        show({ staleExcluded: [{ symbol: 'GONE', name: null }] });

        expect(
            screen.getByText(
                koMessage(
                    'features.email-report-settings.ReportSymbolsPreview.d406d7'
                )
            )
        ).toBeInTheDocument();
        expect(
            screen.queryByText(/리포트에 담을 종목을 모두 뺐어요/)
        ).not.toBeInTheDocument();
        const group = screen.getByRole('group', {
            name: koMessage(
                'features.email-report-settings.ReportSymbolsPreview.staleExcludedGroup'
            ),
        });
        expect(group).toHaveTextContent('GONE');
        // 지워도 리포트는 그대로라는 것과 한도를 차지한다는 것을 알린다(한도는 prop으로 주입).
        expect(group).toHaveTextContent(
            `리포트 제외 한도(${EXCLUDED_LIMIT}개)만 차지해요`
        );
        expect(
            screen.getByRole('button', { name: 'GONE 제외 기록 지우기' })
        ).toHaveTextContent('기록 지우기');
    });

    it('담긴 종목이 있어도 지운 종목의 제외 기록 그룹을 함께 그린다', () => {
        show({
            full: [{ symbol: 'AAPL', name: 'Apple' }],
            staleExcluded: [{ symbol: 'GONE', name: null }],
        });

        expect(
            screen.getByRole('group', {
                name: koMessage(
                    'features.email-report-settings.ReportSymbolsPreview.staleExcludedGroup'
                ),
            })
        ).toHaveTextContent('GONE');
        expect(
            screen.getByRole('switch', { name: 'Apple 상세로 받기' })
        ).toBeInTheDocument();
    });

    it('지운 종목 기록이 없으면 그 그룹을 그리지 않는다', () => {
        show({ full: [{ symbol: 'AAPL', name: 'Apple' }] });

        expect(
            screen.queryByRole('group', {
                name: koMessage(
                    'features.email-report-settings.ReportSymbolsPreview.staleExcludedGroup'
                ),
            })
        ).not.toBeInTheDocument();
    });

    it('포커스 복귀용 컨테이너를 제목으로 이름 붙여 그린다(tabIndex -1)', () => {
        const { container } = show(null);

        const root = container.firstElementChild as HTMLElement;
        expect(root.id).toBe(REPORT_SYMBOLS_PREVIEW_ID);
        expect(root).toHaveAttribute('tabindex', '-1');
        expect(root).toHaveAttribute(
            'aria-labelledby',
            REPORT_SYMBOLS_HEADING_ID
        );
    });
});
