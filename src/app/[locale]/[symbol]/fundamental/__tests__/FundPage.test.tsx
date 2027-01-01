const m = vi.hoisted(() => ({
    facts: vi.fn(),
    peers: vi.fn(),
    shorten: vi.fn(),
    flagNoindex: vi.fn(),
}));
vi.mock('@/entities/fund-profile/server/loadFundFacts', () => ({
    loadFundFacts: m.facts,
}));
vi.mock(
    '@/app/[locale]/[symbol]/fundamental/_components/FundamentalSections',
    () => ({ loadPeers: m.peers, ProfileSection: () => null })
);
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForRuntimeDegrade: m.shorten,
    flagNoindexDegradedRender: m.flagNoindex,
}));

import type { ComponentProps, ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    findAllElementsByType,
    findElementByType,
} from '@/__tests__/utils/findElementByType';
import { ProfileSection } from '@/app/[locale]/[symbol]/fundamental/_components/FundamentalSections';
import { FundPage } from '@/app/[locale]/[symbol]/fundamental/_components/FundPage';
import {
    BOND_HOLDINGS,
    BOND_PROFILE,
    EQUITY_HOLDINGS,
    EQUITY_PROFILE,
} from '@/entities/fund-profile/__tests__/fundFixtures';
import { buildFundView } from '@/entities/fund-profile/lib/fundView';
import type { FundSources } from '@/entities/fund-profile/model';
import { SuppressSymbolBottomAd } from '@/features/ad-slot/model/SymbolBottomAdContext';
import { AdSlot } from '@/features/ad-slot/ui/AdSlot';
import { koMessage } from '@/shared/test-utils/koMessage';
import { CrossLinkCards } from '@/shared/ui/CrossLinkCards';
import { JsonLd } from '@/shared/ui/JsonLd';
import { SymbolPageHeading } from '@/views/symbol/ui/SymbolPageHeading';
import { SymbolTabGroupChips } from '@/views/symbol/ui/SymbolTabGroupChips';
import { ChartConclusionStrip } from '@/widgets/analysis/ui/ChartConclusionStrip';
import { InstrumentNoticeLine } from '@/widgets/analysis/ui/InstrumentNoticeLine';
import { FundHoldingsCard } from '@/widgets/fundamental/sections/fund/FundHoldingsCard';
import { FundNoticeCard } from '@/widgets/fundamental/sections/fund/FundNoticeCard';
import { FundOverviewCard } from '@/widgets/fundamental/sections/fund/FundOverviewCard';
import { FundWeightsCard } from '@/widgets/fundamental/sections/fund/FundWeightsCard';
import { PeersTable } from '@/widgets/fundamental/sections/PeersTable';

type Props = ComponentProps<typeof FundPage>;

const PEERS = [{ symbol: 'VOO', companyName: 'Vanguard', marketCap: 1 }];
const US: Props = {
    symbol: 'SPY',
    locale: 'ko',
    displayName: 'S&P 500 (SPY)',
    assetInfo: { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust' },
    marketProfile: 'us-equity',
    instrument: { kind: 'etf', tracks: 'S&P 500' },
    tabKeys: ['chart', 'fundamental'],
    profile: {
        symbol: 'SPY',
        companyName: 'SPDR S&P 500 ETF Trust',
        sector: 'Financial Services',
        industry: 'Asset Management',
        marketCap: 600_000_000_000,
        ceo: null,
        website: null,
        description: 'Tracks the index.',
    },
    profileDegraded: false,
};
/** 한국 상장 펀드의 프로필은 이름뿐이고 시가총액이 0으로 온다. */
const KR: Props = {
    ...US,
    symbol: '100000.KS',
    assetInfo: { symbol: '100000.KS', name: 'SAMPLE Battery' },
    marketProfile: 'kr-equity',
    instrument: { kind: 'etf' },
    profile: {
        symbol: '100000.KS',
        companyName: 'SAMPLE Battery',
        sector: '',
        industry: '',
        marketCap: 0,
        ceo: null,
        website: null,
        description: null,
    },
};
const NONE = { profile: null, funds: null };

function arrange(
    sources: Pick<FundSources, 'profile' | 'funds'>,
    instrument: Props['instrument'],
    failed: Partial<FundSources> = {}
): void {
    m.facts.mockResolvedValue({
        view: buildFundView(sources, instrument),
        profileFailed: false,
        holdingsFailed: false,
        weightsFailed: false,
        complete:
            failed.profileFailed !== true && failed.holdingsFailed !== true,
        indexable: false,
        ...failed,
    });
}

const propsOf = (tree: ReactElement, type: unknown) =>
    findElementByType(tree, type)?.props as Record<string, unknown> | undefined;
const noticesOf = (tree: ReactElement) =>
    findAllElementsByType(tree, FundNoticeCard).map(
        node => (node.props as { message: string }).message
    );
const LOAD_FAILED = koMessage('app.symbol.FundPage.loadFailed');
const EMPTY = koMessage('app.symbol.FundPage.empty');

describe('FundPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        m.peers.mockResolvedValue(PEERS);
    });

    it('지수형 펀드는 소개, 개요, 보유 종목, 비중, 동종 표를 순서대로 그린다', async () => {
        arrange(
            { profile: EQUITY_PROFILE, funds: EQUITY_HOLDINGS },
            US.instrument
        );
        const tree = await FundPage(US);

        expect(m.facts).toHaveBeenCalledWith('SPY', undefined, US.instrument);
        const main = findAllElementsByType(tree, 'main')[0]?.props as {
            children: unknown[];
        };
        const blocks = main.children
            .flat()
            .map(child => (child as ReactElement | null)?.type)
            .filter(Boolean);
        const order = [
            SymbolTabGroupChips,
            ChartConclusionStrip,
            InstrumentNoticeLine,
            ProfileSection,
            FundOverviewCard,
            FundHoldingsCard,
            FundWeightsCard,
            PeersTable,
            CrossLinkCards,
        ].map(type => blocks.indexOf(type as never));
        expect(order).not.toContain(-1);
        expect(order).toEqual(order.toSorted((a, b) => a - b));

        expect(propsOf(tree, ProfileSection)).toMatchObject({ isFund: true });
        expect(propsOf(tree, FundHoldingsCard)?.holdings).toHaveLength(10);
        expect(propsOf(tree, PeersTable)).toEqual({
            peers: PEERS,
            isFund: true,
        });
        expect(propsOf(tree, CrossLinkCards)).toMatchObject({ isFund: true });
        // 일반 펀드에는 안내 줄이 없다.
        expect(propsOf(tree, InstrumentNoticeLine)).toEqual({ notice: null });
        expect(noticesOf(tree)).toEqual([]);
        expect(findElementByType(tree, AdSlot)).not.toBeNull();
        expect(findElementByType(tree, SuppressSymbolBottomAd)).toBeNull();
        expect(m.shorten).not.toHaveBeenCalled();
        expect(m.flagNoindex).not.toHaveBeenCalled();
    });

    it('제목과 구조화 데이터가 펀드용이고 about을 싣지 않는다', async () => {
        arrange(
            { profile: EQUITY_PROFILE, funds: EQUITY_HOLDINGS },
            US.instrument
        );
        const tree = await FundPage(US);
        const page = propsOf(tree, JsonLd)?.data as Record<string, unknown>;
        expect(page.name).toContain('구성 종목과 보수');
        expect(propsOf(tree, SymbolPageHeading)?.children).toBe(
            'S&P 500 (SPY) 펀드 구성과 보수'
        );
        expect(page.about).toBeUndefined();
        expect(page.dateModified).toBeUndefined();
    });

    it.each([
        ['미국', US],
        ['한국', KR],
    ])(
        '%s 상장 펀드의 구조화 브레드크럼은 탭을 "펀드"라고 부른다',
        async (_label, props) => {
            arrange(NONE, props.instrument);
            const tree = await FundPage(props);
            const breadcrumb = findAllElementsByType(tree, JsonLd).at(-1)
                ?.props as { data: { itemListElement: { name: string }[] } };
            expect(breadcrumb.data.itemListElement.at(-1)?.name).toBe(
                koMessage('shared.symbolTab.fundGroup')
            );
        }
    );

    it.each([
        [{ kind: 'leveraged_etf', leverage: 3 }, 'leveraged_etf'],
        [{ kind: 'inverse_etf' }, 'inverse_etf'],
        [{ kind: 'etn', leverage: 3 }, 'leveraged_etf'],
        [{ kind: 'etn' }, null],
    ] as const)('%j의 상품 안내는 %s다', async (instrument, notice) => {
        arrange(
            { profile: EQUITY_PROFILE, funds: EQUITY_HOLDINGS },
            instrument
        );
        const tree = await FundPage({ ...US, instrument });
        expect(propsOf(tree, InstrumentNoticeLine)).toEqual({ notice });
    });

    it('채권 펀드는 보유 종목 대신 자산 구성을 넘긴다', async () => {
        arrange(
            { profile: BOND_PROFILE, funds: BOND_HOLDINGS },
            { kind: 'etf' }
        );
        const tree = await FundPage(US);
        expect(propsOf(tree, FundHoldingsCard)).toEqual({
            holdings: [],
            assetMix: BOND_HOLDINGS.assetMix,
        });
    });

    it('데이터가 없는 한국 상장이면 제목과 구조화 데이터가 구성과 보수를 약속하지 않는다', async () => {
        arrange(NONE, KR.instrument);
        m.peers.mockResolvedValue([]);
        const tree = await FundPage({ ...KR, displayName: 'SAMPLE' });
        const page = propsOf(tree, JsonLd)?.data as Record<string, unknown>;

        expect(propsOf(tree, SymbolPageHeading)?.children).toBe(
            'SAMPLE 펀드 정보'
        );
        expect(page.name).toContain('펀드 정보');
        expect(page.name).not.toContain('보수');
        expect(page.description).toContain('아직 제공하지 않습니다');
    });

    it('그릴 것이 없는 한국 펀드는 한 문장과 차트 링크로 끝내고 광고를 두지 않는다', async () => {
        arrange(NONE, KR.instrument);
        m.peers.mockResolvedValue([]);
        const tree = await FundPage(KR);

        expect(noticesOf(tree)).toEqual([EMPTY]);
        const action = propsOf(tree, FundNoticeCard)?.action as ReactElement<{
            href: string;
        }>;
        expect(action.props.href).toBe('/100000.KS');
        expect(findElementByType(tree, ProfileSection)).toBeNull();
        expect(findElementByType(tree, PeersTable)).toBeNull();
        expect(findElementByType(tree, AdSlot)).toBeNull();
        expect(findElementByType(tree, SuppressSymbolBottomAd)).not.toBeNull();
        expect(m.shorten).not.toHaveBeenCalled();
    });

    it('이름에서 읽은 값이 있는 한국 펀드는 개요를 그린다', async () => {
        const instrument = { kind: 'etf', tracks: 'KOSPI 200' } as const;
        arrange(NONE, instrument);
        m.peers.mockResolvedValue([]);
        const tree = await FundPage({ ...KR, instrument });
        expect(noticesOf(tree)).toEqual([]);
        expect(propsOf(tree, FundOverviewCard)?.overview).toMatchObject({
            tracks: 'KOSPI 200',
        });
    });

    it('프로필을 읽지 못하면 개요 자리에 안내를 그리고 짧게 다시 만든다', async () => {
        arrange({ profile: null, funds: EQUITY_HOLDINGS }, US.instrument, {
            profileFailed: true,
        });
        const tree = await FundPage(US);
        expect(noticesOf(tree)).toEqual([LOAD_FAILED]);
        expect(findElementByType(tree, FundOverviewCard)).toBeNull();
        expect(m.shorten).toHaveBeenCalledTimes(1);
        expect(m.flagNoindex).toHaveBeenCalledTimes(1);
    });

    it('아무것도 읽지 못했으면 "없다"고 하지 않는다', async () => {
        arrange(NONE, US.instrument, {
            profileFailed: true,
            holdingsFailed: true,
        });
        m.peers.mockResolvedValue([]);
        const tree = await FundPage({
            ...US,
            profile: null,
            profileDegraded: true,
        });
        expect(noticesOf(tree)).toEqual([LOAD_FAILED]);
        expect(findElementByType(tree, AdSlot)).toBeNull();
    });

    it.each([
        ['보유 종목', { holdingsFailed: true }, {}],
        ['펀드 소개', {}, { profile: null, profileDegraded: true }],
    ])(
        '%s만 읽지 못하면 개요를 그리고 그 아래에 안내를 둔다',
        async (_label, failed, over) => {
            arrange(
                { profile: EQUITY_PROFILE, funds: null },
                US.instrument,
                failed
            );
            const tree = await FundPage({ ...US, ...over });
            expect(findElementByType(tree, FundOverviewCard)).not.toBeNull();
            expect(noticesOf(tree)).toEqual([LOAD_FAILED]);
            expect(m.flagNoindex).toHaveBeenCalledTimes(1);
        }
    );

    it('비중만 빠졌으면 안내 없이 다시 만드는 주기만 줄인다', async () => {
        arrange(
            {
                profile: { ...EQUITY_PROFILE, sectorWeights: null },
                funds: EQUITY_HOLDINGS,
            },
            US.instrument,
            { weightsFailed: true }
        );
        const tree = await FundPage(US);
        expect(noticesOf(tree)).toEqual([]);
        expect(m.shorten).toHaveBeenCalledTimes(1);
        expect(m.flagNoindex).not.toHaveBeenCalled();
    });
});
