const { mockLookup } = vi.hoisted(() => ({ mockLookup: vi.fn() }));

vi.mock('@/entities/shared-analysis/actions/getCachedSharedAnalysis', () => ({
    getCachedSharedAnalysis: mockLookup,
}));
vi.mock('next/navigation', () => ({
    notFound: () => {
        throw new Error('NEXT_NOT_FOUND');
    },
}));
vi.mock('next-intl/server', () => ({
    setRequestLocale: vi.fn(),
    getTranslations: vi.fn(async () => (key: string) => key),
}));
const { mockKind } = vi.hoisted(() => ({
    mockKind: vi.fn(async (..._args: unknown[]): Promise<unknown> => undefined),
}));
vi.mock('@/app/[locale]/share/[id]/shareInstrumentKind', () => ({
    shareInstrumentKind: mockKind,
}));
vi.mock('@/app/[locale]/share/[id]/shareKrxTickTable', () => ({
    shareKrxTickTable: vi.fn(async () => undefined),
}));
vi.mock('@/views/share/ShareKindPanel', () => ({
    ShareKindPanel: () => null,
}));
vi.mock('@/features/visitor-ping/ui/ShareOpenedPing', () => ({
    ShareOpenedPing: () => null,
}));

/**
 * 공유받은 분석의 버튼은 공유된 탭으로 간다. 공유 종류(`ShareableKind`)가 곧 종목 탭 주소이고 차트만 종목 루트다 —
 * 그래서 차트가 아닌 종류마다 그 탭 라우트가 실제로 있는지도 함께 본다.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { ReactElement, ReactNode } from 'react';
import SharePage from '@/app/[locale]/share/[id]/page';
import { SHAREABLE_KIND_VALUES } from '@/shared/db/constants';
import { LocaleLink } from '@/shared/ui/LocaleLink';
import { ShareKindPanel } from '@/views/share/ShareKindPanel';

/** 요소 트리에서 `type`이 같은 요소를 모두 모은다. */
function findAll(node: ReactNode, type: unknown): ReactElement[] {
    if (Array.isArray(node)) return node.flatMap(child => findAll(child, type));
    if (typeof node !== 'object' || node === null || !('props' in node)) {
        return [];
    }
    const element = node as ReactElement<{ children?: ReactNode }>;
    return [
        ...(element.type === type ? [element] : []),
        ...findAll(element.props.children, type),
    ];
}

const SYMBOL_ROUTE_DIR = path.resolve(
    process.cwd(),
    'src/app/[locale]/[symbol]'
);

describe('SharePage 종목으로 가는 버튼', () => {
    it.each(SHAREABLE_KIND_VALUES)('%s 공유는 그 탭으로 간다', async kind => {
        mockLookup.mockResolvedValue({
            status: 'found',
            createdAt: new Date('2026-11-20T00:00:00Z'),
            snapshot: {
                kind,
                symbol: 'nvda',
                result: {},
                chartBars: null,
                context: { assetClass: 'us_equity' },
                plain: null,
            },
        });

        const tree = await SharePage({
            params: Promise.resolve({ locale: 'ko', id: 'share-id-1' }),
        });

        const hrefs = findAll(tree, LocaleLink).map(
            link => (link.props as { href?: string }).href
        );
        const expected = kind === 'chart' ? '/NVDA' : `/NVDA/${kind}`;
        expect(hrefs).toEqual([expected]);
        if (kind !== 'chart')
            expect(
                existsSync(path.join(SYMBOL_ROUTE_DIR, kind, 'page.tsx'))
            ).toBe(true);
    });
});

describe('SharePage 상품 종류', () => {
    it('스냅샷의 종목과 자산군으로 읽은 종류를 패널에 넘긴다', async () => {
        mockKind.mockResolvedValueOnce('etf');
        mockLookup.mockResolvedValue({
            status: 'found',
            createdAt: new Date('2026-11-20T00:00:00Z'),
            snapshot: {
                kind: 'overall',
                symbol: 'spy',
                result: {},
                chartBars: null,
                context: { assetClass: 'equity' },
                plain: null,
            },
        });

        const tree = await SharePage({
            params: Promise.resolve({ locale: 'ko', id: 'share-id-1' }),
        });

        expect(mockKind).toHaveBeenLastCalledWith('overall', 'SPY', 'equity');
        expect(findAll(tree, ShareKindPanel)[0]?.props).toMatchObject({
            instrumentKind: 'etf',
        });
    });
});
