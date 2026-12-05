const { mockFindByUser, mockAdd, mockRemove, mockMerge } = vi.hoisted(() => ({
    mockFindByUser: vi.fn(),
    mockAdd: vi.fn(),
    mockRemove: vi.fn(),
    mockMerge: vi.fn(),
}));

vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: vi.fn(),
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: {}, sql: () => null })),
}));
vi.mock('@/entities/watchlist/api', () => ({
    DrizzleWatchlistRepository: vi.fn().mockImplementation(function () {
        return {
            findByUser: mockFindByUser,
            addWithinLimit: mockAdd,
            remove: mockRemove,
            mergeSymbols: mockMerge,
        };
    }),
}));
vi.mock('@/entities/ticker/server/getAssetInfo', () => ({
    getAssetInfo: vi.fn(),
}));

import type { MockedFunction } from 'vitest';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { getAssetInfo } from '@/entities/ticker/server/getAssetInfo';
import { getWatchlistAction } from '@/entities/watchlist/actions/getWatchlistAction';
import { mergeWatchlistAction } from '@/entities/watchlist/actions/mergeWatchlistAction';
import { removeWatchlistItemAction } from '@/entities/watchlist/actions/removeWatchlistItemAction';
import { addWatchlistItem } from '@/entities/watchlist/server/addWatchlistItem';
import {
    WATCHLIST_MAX_LOCAL,
    WATCHLIST_LABEL_MAX_LENGTH,
    WATCHLIST_MAX_MEMBER,
} from '@/shared/config/watchlist';
import type { WatchlistItemRecord } from '@/shared/db/types';

const mockGetCurrentUser = getCurrentUser as MockedFunction<
    typeof getCurrentUser
>;
const mockGetAssetInfo = getAssetInfo as MockedFunction<typeof getAssetInfo>;
const AUTHED_USER = { id: 'user-1', email: 'test@example.com' } as never;

function record(symbol: string, createdAt: string): WatchlistItemRecord {
    return {
        id: `row-${symbol}`,
        userId: 'user-1',
        symbol,
        companyName: null,
        createdAt: new Date(createdAt),
    };
}

describe('getWatchlistAction', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('비로그인이면 빈 배열, 저장소를 부르지 않는다', async () => {
        mockGetCurrentUser.mockResolvedValue(null);
        await expect(getWatchlistAction()).resolves.toEqual([]);
        expect(mockFindByUser).not.toHaveBeenCalled();
    });

    it('최근 담은 순(addedAt 내림차순)으로 뷰를 돌려준다', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockFindByUser.mockResolvedValue([
            record('AAPL', '2026-10-01T00:00:00.000Z'),
            record('MSFT', '2026-10-05T00:00:00.000Z'),
        ]);
        const result = await getWatchlistAction();
        expect(result.map(r => r.symbol)).toEqual(['MSFT', 'AAPL']);
        expect(mockFindByUser).toHaveBeenCalledWith('user-1');
    });
});

describe('addWatchlistItem', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it.each([
        ['ko', '로그인이 필요합니다.'],
        ['en', 'Please sign in.'],
    ] as const)(
        '결과 문구는 넘겨받은 로케일(%s)로 낸다',
        async (locale, message) => {
            mockGetCurrentUser.mockResolvedValue(null);
            const result = await addWatchlistItem(
                { symbol: 'AAPL', label: 'AAPL' },
                locale
            );
            expect(result).toMatchObject({ code: 'unauthenticated', message });
        }
    );

    it('비로그인 → unauthenticated 결과(던지지 않음)', async () => {
        mockGetCurrentUser.mockResolvedValue(null);
        const result = await addWatchlistItem(
            {
                symbol: 'AAPL',
                label: '애플',
            },
            'ko'
        );
        expect(result).toMatchObject({
            status: 'error',
            code: 'unauthenticated',
        });
        expect(mockAdd).not.toHaveBeenCalled();
    });

    it('문자열이 아닌 입력은 invalid_symbol', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        const result = await addWatchlistItem({ symbol: 42, label: 'x' }, 'ko');
        expect(result).toMatchObject({
            status: 'error',
            code: 'invalid_symbol',
        });
    });

    it('저장소가 limit_reached를 돌려주면 limit_reached 오류(상한을 함께 안내)', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockGetAssetInfo.mockResolvedValue({
            symbol: 'AAPL',
            name: 'Apple Inc.',
        } as never);
        mockAdd.mockResolvedValue({ status: 'limit_reached' });
        const result = await addWatchlistItem(
            {
                symbol: 'AAPL',
                label: '애플',
            },
            'ko'
        );
        expect(result).toMatchObject({
            status: 'error',
            code: 'limit_reached',
        });
        expect((result as { message: string }).message).toContain(
            String(WATCHLIST_MAX_MEMBER)
        );
        expect(mockAdd).toHaveBeenCalledWith(
            expect.objectContaining({ userId: 'user-1', symbol: 'AAPL' }),
            WATCHLIST_MAX_MEMBER
        );
    });

    it('저장소가 기존 행을 돌려주면(이미 담긴 심볼의 멱등 재담기) 오류 없이 그 행으로 성공한다', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockGetAssetInfo.mockResolvedValue({
            symbol: 'AAPL',
            name: 'Apple Inc.',
        } as never);
        mockAdd.mockResolvedValue({
            status: 'added',
            item: record('AAPL', '2026-10-01T00:00:00.000Z'),
            created: false,
        });
        const result = await addWatchlistItem(
            {
                symbol: 'AAPL',
                label: '애플',
            },
            'ko'
        );
        expect(result).toEqual({
            status: 'ok',
            created: false,
            item: {
                symbol: 'AAPL',
                companyName: null,
                addedAt: '2026-10-01T00:00:00.000Z',
            },
        });
    });

    it('getAssetInfo가 null이면 symbol_not_found', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockGetAssetInfo.mockResolvedValue(null);
        const result = await addWatchlistItem(
            {
                symbol: 'zzzz',
                label: 'zzzz',
            },
            'ko'
        );
        expect(result).toMatchObject({
            status: 'error',
            code: 'symbol_not_found',
        });
        expect(mockAdd).not.toHaveBeenCalled();
    });

    it('성공 시 클라이언트 라벨(표시명)을 companyName으로 저장하고 뷰를 돌려준다', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockGetAssetInfo.mockResolvedValue({
            symbol: 'AAPL',
            name: 'Apple Inc.',
            koreanName: '애플',
        } as never);
        mockAdd.mockResolvedValue({
            status: 'added',
            item: {
                ...record('AAPL', '2026-10-09T00:00:00.000Z'),
                companyName: '애플',
            },
            created: true,
        });
        const result = await addWatchlistItem(
            {
                symbol: ' aapl ',
                label: '애플',
            },
            'ko'
        );
        expect(mockAdd).toHaveBeenCalledWith(
            {
                userId: 'user-1',
                symbol: 'AAPL',
                companyName: '애플',
            },
            WATCHLIST_MAX_MEMBER
        );
        expect(result).toEqual({
            status: 'ok',
            created: true,
            item: {
                symbol: 'AAPL',
                companyName: '애플',
                addedAt: '2026-10-09T00:00:00.000Z',
            },
        });
    });

    it('라벨이 심볼뿐이면(넛지 경로) getAssetInfo 이름을 companyName으로 쓴다', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockGetAssetInfo.mockResolvedValue({
            symbol: 'AAPL',
            name: 'Apple Inc.',
        } as never);
        mockAdd.mockResolvedValue({
            status: 'added',
            item: record('AAPL', '2026-10-09T00:00:00.000Z'),
            created: true,
        });
        await addWatchlistItem({ symbol: 'AAPL', label: 'AAPL' }, 'ko');
        expect(mockAdd).toHaveBeenCalledWith(
            expect.objectContaining({ companyName: 'Apple Inc.' }),
            WATCHLIST_MAX_MEMBER
        );
    });

    it('라벨이 심볼뿐이고 getAssetInfo에도 이름이 없으면 companyName은 null이다', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockGetAssetInfo.mockResolvedValue({
            symbol: 'ZZZQ',
            name: null,
        } as never);
        mockAdd.mockResolvedValue({
            status: 'added',
            item: record('ZZZQ', '2026-10-09T00:00:00.000Z'),
            created: true,
        });
        await addWatchlistItem({ symbol: 'ZZZQ', label: 'ZZZQ' }, 'ko');
        expect(mockAdd).toHaveBeenCalledWith(
            expect.objectContaining({ symbol: 'ZZZQ', companyName: null }),
            WATCHLIST_MAX_MEMBER
        );
    });

    it('getAssetInfo가 던지면(FMP 장애) 호출부 라벨로 저장을 진행한다', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockGetAssetInfo.mockRejectedValue(new Error('fmp down'));
        mockAdd.mockResolvedValue({
            status: 'added',
            item: {
                ...record('TSLA', '2026-10-09T00:00:00.000Z'),
                companyName: '테슬라',
            },
            created: true,
        });
        const result = await addWatchlistItem(
            {
                symbol: 'TSLA',
                label: '테슬라',
            },
            'ko'
        );
        expect(mockAdd).toHaveBeenCalledWith(
            {
                userId: 'user-1',
                symbol: 'TSLA',
                companyName: '테슬라',
            },
            WATCHLIST_MAX_MEMBER
        );
        expect(result.status).toBe('ok');
    });

    it('클라이언트 라벨이 150자면 100자로 잘라 저장한다', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockGetAssetInfo.mockRejectedValue(new Error('fmp down'));
        mockAdd.mockResolvedValue({
            status: 'added',
            item: record('TSLA', '2026-10-09T00:00:00.000Z'),
            created: true,
        });
        await addWatchlistItem(
            {
                symbol: 'TSLA',
                label: 'x'.repeat(150),
            },
            'ko'
        );
        expect(mockAdd).toHaveBeenCalledWith(
            {
                userId: 'user-1',
                symbol: 'TSLA',
                companyName: 'x'.repeat(WATCHLIST_LABEL_MAX_LENGTH),
            },
            WATCHLIST_MAX_MEMBER
        );
    });

    it('라벨이 심볼과 같으면 companyName은 null', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockGetAssetInfo.mockRejectedValue(new Error('fmp down'));
        mockAdd.mockResolvedValue({
            status: 'added',
            item: record('TSLA', '2026-10-09T00:00:00.000Z'),
            created: true,
        });
        await addWatchlistItem({ symbol: 'TSLA', label: 'tsla' }, 'ko');
        expect(mockAdd).toHaveBeenCalledWith(
            expect.objectContaining({ companyName: null }),
            WATCHLIST_MAX_MEMBER
        );
    });

    it('저장소가 던지면 storage_unavailable', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockGetAssetInfo.mockResolvedValue({
            symbol: 'AAPL',
            name: 'Apple Inc.',
        } as never);
        mockAdd.mockRejectedValue(new Error('db'));
        const result = await addWatchlistItem(
            {
                symbol: 'AAPL',
                label: '애플',
            },
            'ko'
        );
        expect(result).toMatchObject({
            status: 'error',
            code: 'storage_unavailable',
        });
    });
});

describe('removeWatchlistItemAction', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('비로그인 → unauthenticated', async () => {
        mockGetCurrentUser.mockResolvedValue(null);
        await expect(removeWatchlistItemAction('AAPL')).resolves.toMatchObject({
            status: 'error',
            code: 'unauthenticated',
        });
    });

    it('DB 키 안전 형상(SYMBOL_EDGE_RE)만 보고 삭제한다 — 저장 당시보다 엄격해지지 않는다', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockRemove.mockResolvedValue(true);
        await expect(removeWatchlistItemAction('hvo.l')).resolves.toEqual({
            status: 'ok',
        });
        expect(mockRemove).toHaveBeenCalledWith('user-1', 'HVO.L');
    });

    it('형상이 깨진 심볼은 invalid_symbol', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        await expect(removeWatchlistItemAction('AA PL')).resolves.toMatchObject(
            { code: 'invalid_symbol' }
        );
        expect(mockRemove).not.toHaveBeenCalled();
    });
});

describe('mergeWatchlistAction', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('비로그인 → unauthenticated', async () => {
        mockGetCurrentUser.mockResolvedValue(null);
        await expect(
            mergeWatchlistAction([{ symbol: 'AAPL', label: '애플' }])
        ).resolves.toMatchObject({
            code: 'unauthenticated',
        });
    });

    it('형상이 깨진 항목은 버리고, 라벨을 companyName으로 넘기며, 회원 상한을 전달한다', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockMerge.mockResolvedValue({ added: 1, skipped: 0 });
        const result = await mergeWatchlistAction([
            { symbol: 'aapl', label: '애플' },
            { symbol: 'AA PL', label: 'bad' },
            { symbol: 'MSFT', label: 'msft' },
        ]);
        expect(mockMerge).toHaveBeenCalledWith(
            'user-1',
            [
                { symbol: 'AAPL', companyName: '애플' },
                { symbol: 'MSFT', companyName: null },
            ],
            WATCHLIST_MAX_MEMBER
        );
        expect(result).toEqual({ status: 'ok', added: 1, skipped: 0 });
    });

    it('150자 라벨은 100자로 잘라 companyName으로 넘긴다', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockMerge.mockResolvedValue({ added: 1, skipped: 0 });
        await mergeWatchlistAction([
            { symbol: 'AAPL', label: 'y'.repeat(150) },
        ]);
        expect(mockMerge).toHaveBeenCalledWith(
            'user-1',
            [
                {
                    symbol: 'AAPL',
                    companyName: 'y'.repeat(WATCHLIST_LABEL_MAX_LENGTH),
                },
            ],
            WATCHLIST_MAX_MEMBER
        );
    });

    it('로컬 상한보다 많이 오면 앞에서 WATCHLIST_MAX_LOCAL개만 받는다', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockMerge.mockResolvedValue({ added: 0, skipped: 0 });
        const entries = Array.from(
            { length: WATCHLIST_MAX_LOCAL + 5 },
            (_, i) => ({
                symbol: `S${i}`,
                label: `S${i}`,
            })
        );
        await mergeWatchlistAction(entries);
        const [, candidates] = mockMerge.mock.calls.find(
            call => call[0] === 'user-1'
        )!;
        expect(candidates).toHaveLength(WATCHLIST_MAX_LOCAL);
    });

    it('배열이 아니면 invalid_symbol, 저장소를 부르지 않는다', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        await expect(
            mergeWatchlistAction('AAPL' as never)
        ).resolves.toMatchObject({ code: 'invalid_symbol' });
        expect(mockMerge).not.toHaveBeenCalled();
    });

    it('저장소가 던지면 storage_unavailable', async () => {
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mockMerge.mockRejectedValue(new Error('db'));
        await expect(
            mergeWatchlistAction([{ symbol: 'AAPL', label: '애플' }])
        ).resolves.toMatchObject({
            code: 'storage_unavailable',
        });
    });
});
