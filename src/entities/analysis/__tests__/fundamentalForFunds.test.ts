/**
 * 펀더멘털 분석을 시작하는 두 길(액션, 프리웜)이 **실제 상품 판정**으로 펀드를 막는지 본다. 판정 함수는 목이 아니고 그 입력
 * (자산 정보, FMP의 ETF 여부)만 가짜다.
 */
vi.mock('server-only', () => ({}));
const m = vi.hoisted(() => ({
    run: vi.fn(),
    asset: vi.fn(),
    etfFlag: vi.fn(),
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    runFundamentalAnalysis: m.run,
}));
vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: async () => null,
}));
vi.mock('@/entities/ticker/server/getAssetInfoStatic', () => ({
    getAssetInfoStatic: m.asset,
}));
vi.mock('@/entities/ticker/server/resolveUsEtfFlag', () => ({
    resolveUsEtfFlag: m.etfFlag,
    peekUsEtfFlag: vi.fn(),
}));

import { DEEPSEEK_V4_1_FLASH_MODEL } from '@y0ngha/siglens-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runFundamentalAnalysisAction } from '../actions/runFundamentalAnalysisAction';
import { prewarmFundamental } from '../api';

const DONE = { status: 'done', result: {} };

describe.each([
    [
        'runFundamentalAnalysisAction',
        (symbol: string) =>
            runFundamentalAnalysisAction(
                symbol,
                DEEPSEEK_V4_1_FLASH_MODEL,
                'ko'
            ),
    ],
    [
        'prewarmFundamental',
        (symbol: string) => prewarmFundamental(symbol, false),
    ],
])('%s', (_path, start) => {
    beforeEach(() => {
        m.run.mockReset().mockResolvedValue(DONE);
        m.etfFlag.mockReset().mockResolvedValue(false);
    });

    it.each([
        [
            '이름이 펀드라고 말하는',
            'SOXL',
            'Direxion Daily Bull 3X Shares',
            false,
        ],
        ['공급자만 ETF라고 아는', 'GBTC', 'Grayscale Bitcoin Trust', true],
    ])('%s 펀드면 모델을 부르지 않는다', async (_l, symbol, name, isEtf) => {
        m.asset.mockResolvedValue({ symbol, name });
        m.etfFlag.mockResolvedValue(isEtf);
        await expect(start(symbol)).resolves.toEqual({
            status: 'not_for_funds',
        });
        expect(m.run).not.toHaveBeenCalled();
    });

    it('회사면 core를 부른다', async () => {
        m.asset.mockResolvedValue({ symbol: 'AAPL', name: 'Apple Inc.' });
        await expect(start('AAPL')).resolves.toEqual(DONE);
        expect(m.run).toHaveBeenCalledTimes(1);
    });
});
