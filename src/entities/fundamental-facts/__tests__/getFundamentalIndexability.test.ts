vi.mock('server-only', () => ({}));
const m = vi.hoisted(() => ({
    profile: vi.fn(),
    instrument: vi.fn(),
    fund: vi.fn(),
    company: vi.fn(),
}));
vi.mock('@/entities/ticker/server/getProfileResilient', () => ({
    getProfileResilient: m.profile,
}));
vi.mock('@/entities/ticker/server/loadPageInstrumentProfile', () => ({
    loadPageInstrument: m.instrument,
}));
vi.mock('@/entities/fund-profile/server/loadFundFacts', () => ({
    loadFundFacts: m.fund,
}));
vi.mock('../server/getFundamentalFacts', () => ({
    getFundamentalFacts: m.company,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getFundamentalIndexability } from '../server/getFundamentalIndexability';

const ASSET = { symbol: 'BRK.B', name: 'Sample', fmpSymbol: 'BRK-B' };
const ETF = { kind: 'etf' };
const settled = (instrument: object) => ({ instrument, settled: true });
const check = () => getFundamentalIndexability('BRK.B', ASSET);

describe('getFundamentalIndexability', () => {
    beforeEach(() => {
        m.profile
            .mockReset()
            .mockResolvedValue({ profile: { sector: '' }, degraded: false });
        m.instrument.mockReset().mockResolvedValue(settled({ kind: 'stock' }));
        m.fund
            .mockReset()
            .mockResolvedValue({ complete: true, indexable: true });
        m.company
            .mockReset()
            .mockResolvedValue({ facts: [], complete: true, indexable: false });
    });

    it('회사는 사실 게이트로 정한다', async () => {
        await expect(check()).resolves.toEqual({
            complete: true,
            indexable: false,
        });
        expect(m.company).toHaveBeenCalledWith('BRK.B');
        expect(m.fund).not.toHaveBeenCalled();
    });

    it('펀드는 본문과 같은 인자로 펀드 데이터를 읽어 정한다', async () => {
        m.instrument.mockResolvedValue(settled(ETF));
        await expect(check()).resolves.toEqual({
            complete: true,
            indexable: true,
        });
        expect(m.fund).toHaveBeenCalledWith('BRK.B', 'BRK-B', ETF);
        expect(m.company).not.toHaveBeenCalled();
    });

    it('상품 종류를 읽지 못했으면 회사의 사실이 충분해도 판정하지 않는다', async () => {
        m.instrument.mockResolvedValue({
            instrument: { kind: 'stock' },
            settled: false,
        });
        m.company.mockResolvedValue({
            facts: [],
            complete: true,
            indexable: true,
        });
        await expect(check()).resolves.toEqual({
            complete: false,
            indexable: false,
        });
    });

    it.each([
        ['degrade', { profile: null, degraded: true }, false],
        ['없음', { profile: null, degraded: false }, true],
    ])(
        '프로필 %s이면 어느 쪽 데이터도 읽지 않고 noindex다',
        async (_label, profile, complete) => {
            m.profile.mockResolvedValue(profile);
            m.instrument.mockResolvedValue(settled(ETF));
            await expect(check()).resolves.toEqual({
                indexable: false,
                complete,
            });
            expect(m.fund).not.toHaveBeenCalled();
            expect(m.company).not.toHaveBeenCalled();
        }
    );
});
