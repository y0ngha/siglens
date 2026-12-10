vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: vi.fn(),
}));
vi.mock('@/features/email-report-settings/ui/ReportSymbolChip', () => ({
    ReportSymbolChip: ({
        symbol,
        name,
        mode,
    }: {
        symbol: string;
        name: string | null;
        mode: string;
    }) => <li data-mode={mode}>{name ?? symbol}</li>,
}));
vi.mock('@/features/email-report-settings/ui/ReportSymbolRow', () => ({
    ReportSymbolRow: ({
        symbol,
        name,
        isDetail,
    }: {
        symbol: string;
        name: string | null;
        isDetail: boolean;
    }) => <li data-detail={String(isDetail)}>{name ?? symbol}</li>,
}));
vi.mock('@/app/[locale]/email-report/_lib/loadReportPreview', () => ({
    loadReportPreview: vi.fn(),
}));

import { render, screen } from '@testing-library/react';
import { loadReportPreview } from '@/app/[locale]/email-report/_lib/loadReportPreview';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import {
    EMAIL_REPORT_MAX_EXCLUDED_SYMBOLS,
    EMAIL_REPORT_MAX_SYMBOLS,
} from '@/entities/email-report/lib/emailReportConstants';
import { koMessage } from '@/shared/test-utils/koMessage';
import { ReportPreviewLoader } from '../IncludedSymbolsNote';

describe('ReportPreviewLoader', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('미리보기 로더는 현재 회원의 대상 종목을 줄로 그리고(상세·요약 표시), 상세·제외 상한을 상수에서 넘긴다', async () => {
        vi.mocked(getCurrentUser).mockResolvedValue({ id: 'u-1' } as never);
        vi.mocked(loadReportPreview).mockResolvedValue({
            full: [{ symbol: 'AAPL', name: 'Apple' }],
            brief: [{ symbol: 'TSLA', name: 'Tesla' }],
            excluded: [{ symbol: 'NVDA', name: 'NVIDIA' }],
            staleExcluded: [{ symbol: 'GONE', name: null }],
        });

        render(await ReportPreviewLoader());

        expect(loadReportPreview).toHaveBeenCalledWith('u-1');
        expect(screen.getByText('Apple')).toHaveAttribute(
            'data-detail',
            'true'
        );
        expect(screen.getByText('Tesla')).toHaveAttribute(
            'data-detail',
            'false'
        );
        expect(
            screen.getByText(
                `상세는 ${EMAIL_REPORT_MAX_SYMBOLS}개까지 받을 수 있어요. 나머지는 요약으로 받아요.`
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                new RegExp(
                    `${EMAIL_REPORT_MAX_EXCLUDED_SYMBOLS}개\\)만 차지해요`
                )
            )
        ).toBeInTheDocument();
        expect(screen.getByText('NVIDIA')).toHaveAttribute(
            'data-mode',
            'include'
        );
        expect(screen.getByText('GONE')).toHaveAttribute('data-mode', 'clear');
    });

    it('종목 조회가 실패하면(null) 미리보기만 안내로 대체한다', async () => {
        vi.mocked(getCurrentUser).mockResolvedValue({ id: 'u-1' } as never);
        vi.mocked(loadReportPreview).mockResolvedValue(null);

        render(await ReportPreviewLoader());

        expect(
            screen.getByText(
                koMessage(
                    'features.email-report-settings.ReportSymbolsPreview.2f3e5b'
                )
            )
        ).toBeInTheDocument();
    });
});
