vi.mock('server-only', () => ({}));
const { sources } = vi.hoisted(() => ({ sources: vi.fn() }));
vi.mock('../server/loadFundSources', () => ({ loadFundSources: sources }));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFundView } from '../lib/fundView';
import type { FundSources } from '../model';
import { loadFundFacts } from '../server/loadFundFacts';
import { EQUITY_HOLDINGS, EQUITY_PROFILE } from './fundFixtures';

const INSTRUMENT = { kind: 'leveraged_etf', leverage: 3 } as const;
const READ: FundSources = {
    profile: EQUITY_PROFILE,
    funds: EQUITY_HOLDINGS,
    profileFailed: false,
    holdingsFailed: false,
    weightsFailed: false,
};
const load = () => loadFundFacts('BRK.B', 'BRK-B', INSTRUMENT);

describe('loadFundFacts', () => {
    beforeEach(() => {
        sources.mockReset().mockResolvedValue(READ);
    });

    it('읽은 데이터와 상품 구조로 화면 값을 만들어 색인 판정과 함께 준다', async () => {
        await expect(load()).resolves.toEqual({
            view: buildFundView(READ, INSTRUMENT),
            profileFailed: false,
            holdingsFailed: false,
            weightsFailed: false,
            complete: true,
            indexable: true,
        });
        expect(sources).toHaveBeenCalledExactlyOnceWith('BRK.B', 'BRK-B');
    });

    it.each(['profileFailed', 'holdingsFailed'] as const)(
        '%s면 값이 충분해도 불완전하고 색인하지 않는다',
        async failure => {
            sources.mockResolvedValue({ ...READ, [failure]: true });
            await expect(load()).resolves.toMatchObject({
                [failure]: true,
                complete: false,
                indexable: false,
            });
        }
    );

    it('비중만 빠졌으면 알리기만 하고 판정은 그대로다', async () => {
        sources.mockResolvedValue({
            ...READ,
            profile: { ...EQUITY_PROFILE, sectorWeights: null },
            weightsFailed: true,
        });
        await expect(load()).resolves.toMatchObject({
            weightsFailed: true,
            complete: true,
            indexable: true,
        });
    });

    it('모두 읽었지만 보유 종목이 없으면 완전하되 색인하지 않는다', async () => {
        sources.mockResolvedValue({ ...READ, funds: null });
        await expect(load()).resolves.toMatchObject({
            complete: true,
            indexable: false,
        });
    });
});
