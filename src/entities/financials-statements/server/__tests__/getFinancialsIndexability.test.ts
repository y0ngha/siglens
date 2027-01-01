// spy → vi.mock → imports 순서 (TESTING.md#TE-1)
const { mockProfile, mockSnapshot, mockListing, mockEtfFlag } = vi.hoisted(
    () => ({
        mockListing: vi.fn(),
        mockEtfFlag: vi.fn(),
        mockProfile: vi.fn(),
        mockSnapshot: vi.fn(),
    })
);

// I/O(FMP 프로필·재무 6종, 상장 유형, FMP `isEtf`)만 목으로 둔다. 자산 분류와 데이터 기준은 실제 함수가 판정한다.
vi.mock('@/entities/ticker/server/getProfileResilient', () => ({
    getProfileResilient: mockProfile,
}));
vi.mock('@/entities/ticker/server/resolveKrxTickTable', () => ({
    resolveKrxTickTableStatic: mockListing,
}));
vi.mock('@/entities/ticker/server/resolveUsEtfFlag', () => ({
    resolveUsEtfFlagStatic: mockEtfFlag,
}));
vi.mock('../getFinancialsSnapshot', () => ({
    getFinancialsSnapshot: mockSnapshot,
}));

import type { FinancialsSnapshot } from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getFinancialsIndexability } from '../getFinancialsIndexability';

const row = <
    K extends keyof FinancialsSnapshot,
>(): FinancialsSnapshot[K][number] =>
    ({}) as unknown as FinancialsSnapshot[K][number];

const snapshotOf = (counts: {
    income?: number;
    balance?: number;
    cashFlow?: number;
}): FinancialsSnapshot => ({
    income: Array.from({ length: counts.income ?? 0 }, row<'income'>),
    balance: Array.from({ length: counts.balance ?? 0 }, row<'balance'>),
    cashFlow: Array.from({ length: counts.cashFlow ?? 0 }, row<'cashFlow'>),
    incomeGrowth: [],
    financialGrowth: [],
    cashFlowGrowth: [],
});

const AAPL = { symbol: 'AAPL', name: 'Apple Inc.' };

beforeEach(() => {
    vi.clearAllMocks();
    mockListing.mockResolvedValue('etp');
    mockEtfFlag.mockResolvedValue(false);
    mockProfile.mockResolvedValue({
        profile: { sector: 'Technology' },
        degraded: false,
    });
    mockSnapshot.mockResolvedValue(
        snapshotOf({ income: 5, balance: 5, cashFlow: 5 })
    );
});

describe('getFinancialsIndexability', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('손익 여러 기간과 다른 표가 있는 주식은 색인한다(본문과 같은 인자로 스냅샷을 읽는다)', async () => {
        await expect(getFinancialsIndexability('AAPL', AAPL)).resolves.toEqual({
            indexable: true,
            complete: true,
        });
        // 페이지 본문(`getFinancialsPageData`)과 같은 `React.cache` 인자 — 한 요청에서 FMP 왕복이 늘지 않는다.
        expect(mockSnapshot).toHaveBeenCalledWith('AAPL');
    });

    it('재무상태표나 현금흐름표 하나만 있어도 색인한다', async () => {
        mockSnapshot.mockResolvedValue(snapshotOf({ income: 2, cashFlow: 1 }));
        expect((await getFinancialsIndexability('AAPL', AAPL)).indexable).toBe(
            true
        );
        mockSnapshot.mockResolvedValue(snapshotOf({ income: 2, balance: 1 }));
        expect((await getFinancialsIndexability('AAPL', AAPL)).indexable).toBe(
            true
        );
    });

    it('ETF·지수는 FMP를 읽지 않고 확정 noindex다(본문은 FinancialsNotApplicable)', async () => {
        await expect(
            getFinancialsIndexability('SPY', { symbol: 'SPY', name: 'SPY' })
        ).resolves.toEqual({ indexable: false, complete: true });
        await expect(
            getFinancialsIndexability('^GSPC', {
                symbol: '^GSPC',
                name: 'S&P 500',
                fmpSymbol: '^GSPC',
            })
        ).resolves.toEqual({ indexable: false, complete: true });
        expect(mockProfile).not.toHaveBeenCalled();
        expect(mockSnapshot).not.toHaveBeenCalled();
    });

    it('국내 상장 ETF와 공급자만 ETF로 아는 미국 펀드도 재무제표를 읽지 않는다', async () => {
        mockEtfFlag.mockResolvedValue(true);
        await expect(
            getFinancialsIndexability('100000.KS', {
                symbol: '100000.KS',
                name: 'KODEX 200',
            })
        ).resolves.toEqual({ indexable: false, complete: true });
        await expect(
            getFinancialsIndexability('GBTC', {
                symbol: 'GBTC',
                name: 'Grayscale Bitcoin Trust',
            })
        ).resolves.toEqual({ indexable: false, complete: true });
        expect(mockProfile).not.toHaveBeenCalled();
        expect(mockSnapshot).not.toHaveBeenCalled();
    });

    it('공급자의 ETF 여부를 읽지 못하면 재무제표가 충분해도 불완전한 noindex다', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        mockEtfFlag.mockRejectedValue(new Error('FMP 429'));
        await expect(getFinancialsIndexability('AAPL', AAPL)).resolves.toEqual({
            indexable: false,
            complete: false,
        });
        expect(mockSnapshot).not.toHaveBeenCalled();
    });

    it('프로필 degrade는 불완전한 noindex다(본문은 안내 화면)', async () => {
        mockProfile.mockResolvedValue({ profile: null, degraded: true });
        await expect(getFinancialsIndexability('AAPL', AAPL)).resolves.toEqual({
            indexable: false,
            complete: false,
        });
        expect(mockSnapshot).not.toHaveBeenCalled();
    });

    it('프로필이 없으면 확정 noindex다(본문은 404)', async () => {
        mockProfile.mockResolvedValue({ profile: null, degraded: false });
        await expect(getFinancialsIndexability('AAPL', AAPL)).resolves.toEqual({
            indexable: false,
            complete: true,
        });
        expect(mockSnapshot).not.toHaveBeenCalled();
    });

    it('재무 3표가 모두 비면 불완전한 noindex다(본문은 안내 화면)', async () => {
        mockSnapshot.mockResolvedValue(snapshotOf({}));
        await expect(getFinancialsIndexability('AAPL', AAPL)).resolves.toEqual({
            indexable: false,
            complete: false,
        });
    });

    it.each([
        ['손익 한 기간뿐', { income: 1, balance: 5, cashFlow: 5 }],
        ['손익만 있음', { income: 5 }],
        ['손익 없음', { balance: 5, cashFlow: 5 }],
    ])('%s이면 렌더는 하되 확정 noindex다', async (_label, counts) => {
        mockSnapshot.mockResolvedValue(snapshotOf(counts));
        await expect(getFinancialsIndexability('AAPL', AAPL)).resolves.toEqual({
            indexable: false,
            complete: true,
        });
    });
});
