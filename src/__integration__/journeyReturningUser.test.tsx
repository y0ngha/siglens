import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Timeframe, ModelId } from '@y0ngha/siglens-core';
import { koMessage } from '@/shared/test-utils/koMessage';
import { SymbolTabs } from '@/views/symbol/SymbolTabs';
import { ModelSelector } from '@/widgets/analysis/ModelSelector';
import { TimeframeSelector } from '@/widgets/chart/TimeframeSelector';
import { SectorTabs } from '@/widgets/dashboard/ui/sector-signal/SectorTabs';

let mockPathname = '/market';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
    usePathname: () => mockPathname,
    useSearchParams: () => new URLSearchParams(),
}));

vi.mock('next/link', () => ({
    default: ({
        href,
        children,
        ...props
    }: {
        href: string;
        children: React.ReactNode;
        [key: string]: unknown;
    }) => (
        <a href={href} {...props}>
            {children}
        </a>
    ),
}));

vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: {}, sql: () => null })),
}));

/**
 * `SectorTabs`가 섹터 목록을 **prop으로** 받으므로 모듈 목이 필요 없다.
 * (예전에는 모듈 최상단 `SIGNAL_SECTORS`를 읽어서 목이 필수였다.)
 */
const TEST_SECTORS = [
    { symbol: 'XLK', sectorName: 'Technology', koreanName: '기술' },
    { symbol: 'XLV', sectorName: 'Healthcare', koreanName: '헬스케어' },
    { symbol: 'XLF', sectorName: 'Financials', koreanName: '금융' },
] as const;

vi.mock('@/shared/ui/tabs/TabsUnderline', async () => {
    const { createTabsUnderlineMock } =
        await import('./helpers/TabsUnderlineMock');
    return createTabsUnderlineMock();
});

vi.mock('@/shared/config/market', () => ({
    TIMEFRAMES: ['1Day', '1Hour'] as Timeframe[],
}));

vi.mock('@y0ngha/siglens-core', () => ({
    isClaudeAdaptiveModelSpec: (s: { thinkingApi?: string }) =>
        s.thinkingApi === 'adaptive',
    isClaudeBudgetModelSpec: (s: { thinkingApi?: string }) =>
        s.thinkingApi === 'budget',
    isReasoningToggleable: () => true,
    getModelAccess: (m: string) =>
        m === 'claude-opus-5-5' || m === 'gpt-6.2-astra' ? 'byok' : 'free',
    supportsHardOff: () => true,
    resolveReasoningConfig: (
        modes: { off: unknown; on: unknown; default: string },
        r?: boolean
    ) => ((r ?? modes.default === 'on') ? modes.on : modes.off),
    isFreeModel: vi.fn(() => true),
}));

vi.mock('@/shared/hooks/usePopoverToggle', () => ({
    usePopoverToggle: () => ({
        isOpen: false,
        toggle: vi.fn(),
        close: vi.fn(),
    }),
}));

// useAssetInfo returns a resolved equity asset so all us-equity tabs are rendered.
// (undefined = loading → shows placeholder div; null = unknown → shows us-equity tabs)
vi.mock('@/entities/ticker/hooks/useAssetInfo', () => ({
    useAssetInfo: vi.fn(() => ({ symbol: 'AAPL', name: 'Apple Inc.' })),
}));

describe('Journey: Returning User', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockPathname = '/market';
    });

    describe('Step 1: Dashboard -> Sector scan', () => {
        it('renders sector tabs on dashboard', () => {
            render(
                <SectorTabs
                    sectors={TEST_SECTORS}
                    activeSector="XLK"
                    onChange={vi.fn()}
                />
            );
            expect(screen.getByText('기술')).toBeInTheDocument();
            expect(screen.getByText('헬스케어')).toBeInTheDocument();
        });

        it('allows switching sectors', async () => {
            const onChange = vi.fn();
            render(
                <SectorTabs
                    sectors={TEST_SECTORS}
                    activeSector="XLK"
                    onChange={onChange}
                />
            );
            const user = userEvent.setup();
            await user.click(screen.getByText('헬스케어'));
            expect(onChange).toHaveBeenCalledWith('XLV');
        });
    });

    describe('Step 2: Navigate to symbol', () => {
        it('renders symbol tabs after navigation', () => {
            mockPathname = '/AAPL';
            render(<SymbolTabs symbol="AAPL" />);
            expect(screen.getByText('차트')).toBeInTheDocument();
        });
    });

    describe('Step 3: Change timeframe and indicators', () => {
        it('renders timeframe options', () => {
            render(
                <TimeframeSelector
                    value={'1Day' as Timeframe}
                    onChange={vi.fn()}
                />
            );
            expect(screen.getByText('1일')).toBeInTheDocument();
            expect(screen.getByText('1시간')).toBeInTheDocument();
        });

        it('changes timeframe when clicked', async () => {
            const onChange = vi.fn();
            render(
                <TimeframeSelector
                    value={'1Day' as Timeframe}
                    onChange={onChange}
                />
            );
            const user = userEvent.setup();
            await user.click(screen.getByText('1시간'));
            expect(onChange).toHaveBeenCalledWith('1Hour');
        });
    });

    describe('Step 4: Model selector interaction', () => {
        it('renders model selector with selected model', () => {
            render(
                <ModelSelector
                    selectedModel={'gemini-3.5-flash-lite' as ModelId}
                    onModelChange={vi.fn()}
                    allowedModels={[
                        'gemini-3.5-flash-lite' as ModelId,
                        'deepseek-v4.1-flash' as ModelId,
                    ]}
                />
            );
            expect(
                screen.getByLabelText(
                    koMessage('widgets.analysis.ModelSelector.1db1df')
                )
            ).toBeInTheDocument();
        });

        it('opens model dropdown on click', async () => {
            render(
                <ModelSelector
                    selectedModel={'gemini-3.5-flash-lite' as ModelId}
                    onModelChange={vi.fn()}
                    allowedModels={['gemini-3.5-flash-lite' as ModelId]}
                />
            );
            const user = userEvent.setup();
            await user.click(
                screen.getByLabelText(
                    koMessage('widgets.analysis.ModelSelector.1db1df')
                )
            );
            expect(
                screen.getByLabelText(
                    koMessage('widgets.analysis.ModelSelector.1db1df')
                )
            ).toHaveAttribute('aria-expanded');
        });
    });
});
