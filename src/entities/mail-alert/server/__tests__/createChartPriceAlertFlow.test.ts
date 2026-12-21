const { readReference } = vi.hoisted(() => ({ readReference: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('../priceAlertReference', () => ({
    readPriceAlertReference: readReference,
}));

import {
    clusterKeyLevels,
    validateKeyLevels,
    type KeyLevels,
    type Tier,
} from '@y0ngha/siglens-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { guestSubject } from '@/shared/lib/guestSubject';
import type {
    PriceAlertCreateResult,
    PriceAlertProposalState,
} from '../../model';
import {
    createChartPriceAlertFlow as createFlowWithShown,
    listChartPriceAlertOptions,
    type ChartPriceAlertDeps,
} from '../createChartPriceAlertFlow';
import {
    priceAlertSubject,
    verifyPriceAlertProposal,
} from '../priceAlertProposalToken';

const SECRET = 'price-alert-test-secret-0123456789abcdef';
/** 2026-11-25(수) 10:00 ET — 미국장 개장 중. */
const NOW = new Date('2026-11-25T15:00:00Z');
const ANALYZED_AT = new Date('2026-11-25T12:00:00.000Z');
const MEMBER = '11111111-1111-4111-8111-111111111111';
const GUEST_ID = '22222222-2222-4222-8222-222222222222';
const PRICE = 180;

/** 저장된(등급 필터 전) 분석 — 저항 190·200, 지지 170·160, 진입 구간 위의 손절 170. */
const STORED = {
    trend: 'bullish',
    keyLevels: {
        resistance: [
            { price: 200, strength: 'strong', reason: 'r' },
            { price: 190, strength: 'strong', reason: 'r' },
        ],
        support: [
            { price: 160, strength: 'strong', reason: 's' },
            { price: 170, strength: 'strong', reason: 's' },
        ],
    },
    actionRecommendation: {
        entryPrices: [175, 178],
        stopLoss: 168,
        takeProfitPrices: [200],
    },
};

/** 패널이 보인 가격 — 서버가 같은 규칙으로 고르는 값(저장된 분석과 PRICE 기준). */
const SHOWN = {
    resistance: clusterKeyLevels(
        validateKeyLevels(STORED.keyLevels as unknown as KeyLevels),
        PRICE
    ).resistance[0]?.price as number,
    support: clusterKeyLevels(
        validateKeyLevels(STORED.keyLevels as unknown as KeyLevels),
        PRICE
    ).support[0]?.price as number,
    invalidation: 168,
} as const;

function createFlow(
    deps: ChartPriceAlertDeps,
    symbol: string,
    kind: keyof typeof SHOWN,
    shown: number = SHOWN[kind]
) {
    return createFlowWithShown(deps, symbol, kind, shown);
}

interface Overrides {
    tier?: Tier;
    memberId?: string | null;
    guestId?: string | null;
    minted?: string | null;
    profile?: MarketProfileId;
    analysis?: unknown;
    withinLimit?: boolean;
    created?: PriceAlertCreateResult;
    secret?: string | null;
}

/** `analysis: null`은 "읽을 분석이 없음"이다. */
function analysisRow(
    analysis: unknown
): { generatedAt: Date; result: unknown } | null {
    if (analysis === null) return null;
    return { generatedAt: ANALYZED_AT, result: analysis };
}

function setup(overrides: Overrides = {}) {
    const create = vi.fn(
        async (_token: string): Promise<PriceAlertCreateResult> =>
            overrides.created ?? {
                status: 'created',
                maskedEmail: 'a***@b.com',
                owner: 'member',
                stored: {
                    condition: { kind: 'close_below', level: 1 },
                    expiresOn: '2026-12-24',
                },
            }
    );
    const stateOf = vi.fn(
        async (_token: string): Promise<PriceAlertProposalState> => ({
            status: 'ready',
            mode: 'new',
            accountEmail: 'me@example.com',
        })
    );
    const mintGuestId = vi.fn(async () =>
        'minted' in overrides ? (overrides.minted ?? null) : GUEST_ID
    );
    const latestAnalysis = vi.fn(async () =>
        !('analysis' in overrides)
            ? { generatedAt: ANALYZED_AT, result: STORED }
            : analysisRow(overrides.analysis)
    );
    const deps: ChartPriceAlertDeps = {
        secret: 'secret' in overrides ? (overrides.secret ?? null) : SECRET,
        now: () => NOW,
        tier: async () => overrides.tier ?? 'pro',
        memberId: async () =>
            'memberId' in overrides ? (overrides.memberId ?? null) : MEMBER,
        readGuestId: async () => overrides.guestId ?? null,
        mintGuestId,
        guestSubject,
        resolveAsset: async () => null,
        profileOf: () => overrides.profile ?? 'us-equity',
        latestAnalysis,
        withinRateLimit: async () => overrides.withinLimit ?? true,
        create,
        stateOf,
    };
    return { deps, create, stateOf, mintGuestId, latestAnalysis };
}

/** 토큰에서 서버가 만든 제안을 읽는다. */
function proposalOf(token: string | null) {
    expect(token).not.toBeNull();
    const proposal = verifyPriceAlertProposal(SECRET, token);
    expect(proposal).not.toBeNull();
    return proposal as NonNullable<typeof proposal>;
}

describe('createChartPriceAlertFlow', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        readReference.mockResolvedValue({
            price: PRICE,
            quoteAt: NOW.toISOString(),
            referenceClose: 179,
        });
    });

    it('저항선: 지금 가격 위의 가장 가까운 저항선을 서버가 최신 분석에서 읽어 기존 만들기 흐름에 넘긴다', async () => {
        const { deps, create } = setup();

        const outcome = await createFlow(deps, 'AAPL', 'resistance');

        expect(outcome.result.status).toBe('created');
        expect(outcome.token).toBeNull();
        const token = create.mock.lastCall?.[0] ?? null;
        const proposal = proposalOf(token);
        expect(proposal).toMatchObject({
            symbol: 'AAPL',
            market: 'us',
            basis: 'price_level',
            analysisAt: null,
            condition: { kind: 'close_above', level: 190 },
            subject: priceAlertSubject(SECRET, MEMBER),
        });
    });

    it('지지선: 지금 가격 아래의 가장 가까운 지지선', async () => {
        const { deps, create } = setup();

        await createFlow(deps, 'AAPL', 'support');

        expect(proposalOf(create.mock.lastCall?.[0] ?? null).condition).toEqual(
            { kind: 'close_below', level: 170 }
        );
    });

    it('흐름이 깨지는 가격: 분석 기준(analysis_invalidation)이고 분석 시각을 싣는다', async () => {
        const { deps, create } = setup();

        await createFlow(deps, 'AAPL', 'invalidation');

        expect(proposalOf(create.mock.lastCall?.[0] ?? null)).toMatchObject({
            basis: 'analysis_invalidation',
            analysisAt: ANALYZED_AT.toISOString(),
            condition: { kind: 'close_below', level: 168 },
        });
    });

    it('약세 판단에서는 흐름이 깨지는 가격을 만들지 않는다(카드가 그 행을 그리지 않는다)', async () => {
        const { deps, create } = setup({
            analysis: { ...STORED, trend: 'bearish' },
        });

        const outcome = await createFlow(deps, 'AAPL', 'invalidation');

        expect(outcome.result.status).toBe('unavailable');
        expect(create).not.toHaveBeenCalled();
    });

    it('호출자 등급이 못 보는 가격대는 알림 기준으로도 쓰지 않는다', async () => {
        const { deps, create } = setup({ tier: 'free' });

        const outcome = await createFlow(deps, 'AAPL', 'resistance');

        expect(outcome.result.status).toBe('unavailable');
        expect(create).not.toHaveBeenCalled();
    });

    it('미국·한국 주식이 아니면(코인) 시세도 읽지 않고 만들지 않는다', async () => {
        const { deps, create, latestAnalysis } = setup({ profile: 'crypto' });

        const outcome = await createFlow(deps, 'BTCUSD', 'support');

        expect(outcome.result.status).toBe('unavailable');
        expect(readReference).not.toHaveBeenCalled();
        expect(latestAnalysis).not.toHaveBeenCalled();
        expect(create).not.toHaveBeenCalled();
    });

    it('한국 주식은 kr 시장으로 만든다', async () => {
        const { deps, create } = setup({ profile: 'kr-equity' });

        await createFlow(deps, '005930.KS', 'support');

        expect(proposalOf(create.mock.lastCall?.[0] ?? null).market).toBe('kr');
    });

    it('가격이 지금 시세의 ×0.5~×2 밖이면 만들지 않는다', async () => {
        const { deps, create } = setup({
            analysis: {
                ...STORED,
                keyLevels: {
                    ...STORED.keyLevels,
                    resistance: [
                        { price: 400, strength: 'strong', reason: 'r' },
                    ],
                },
            },
        });

        const outcome = await createFlow(deps, 'AAPL', 'resistance');

        expect(outcome.result.status).toBe('unavailable');
        expect(create).not.toHaveBeenCalled();
    });

    it('그 사이 시세가 이미 조건에 닿았으면 already_met이다', async () => {
        readReference.mockResolvedValue({
            price: 165,
            quoteAt: NOW.toISOString(),
            referenceClose: 166,
        });
        const { deps, create } = setup();

        const outcome = await createFlow(deps, 'AAPL', 'invalidation');

        expect(outcome.result.status).toBe('already_met');
        expect(create).not.toHaveBeenCalled();
    });

    it('시세를 못 읽으면 만들지 않는다', async () => {
        readReference.mockResolvedValue(null);
        const { deps, create } = setup();

        const outcome = await createFlow(deps, 'AAPL', 'support');

        expect(outcome.result.status).toBe('unavailable');
        expect(create).not.toHaveBeenCalled();
    });

    it('최신 분석이 없거나 읽을 수 없으면 만들지 않는다', async () => {
        const none = setup({ analysis: null });
        expect(
            (await createFlow(none.deps, 'AAPL', 'support')).result.status
        ).toBe('unavailable');
        const broken = setup({ analysis: 'broken' });
        expect(
            (await createFlow(broken.deps, 'AAPL', 'support')).result.status
        ).toBe('unavailable');
    });

    it('서명 비밀이 없으면 아무것도 읽지 않는다', async () => {
        const { deps, latestAnalysis } = setup({ secret: null });

        const outcome = await createFlow(deps, 'AAPL', 'support');

        expect(outcome.result.status).toBe('unavailable');
        expect(latestAnalysis).not.toHaveBeenCalled();
    });

    it('IP 한도를 넘으면 rate_limited이고 아무것도 읽지 않는다', async () => {
        const { deps, latestAnalysis, mintGuestId } = setup({
            withinLimit: false,
            memberId: null,
        });

        const outcome = await createFlow(deps, 'AAPL', 'support');

        expect(outcome.result.status).toBe('rate_limited');
        expect(latestAnalysis).not.toHaveBeenCalled();
        expect(mintGuestId).not.toHaveBeenCalled();
    });

    describe('비회원', () => {
        it('쿠키가 있으면 발급하지 않고 그 id로 기존 흐름에 넘긴다 — 코드 확인이 필요하면 토큰을 돌려준다', async () => {
            const { deps, create, mintGuestId, stateOf } = setup({
                memberId: null,
                guestId: GUEST_ID,
                created: { status: 'needs_code' },
            });
            stateOf.mockResolvedValue({
                status: 'ready',
                mode: 'new',
                accountEmail: null,
            });

            const outcome = await createFlow(deps, 'AAPL', 'support');

            expect(mintGuestId).not.toHaveBeenCalled();
            expect(create).toHaveBeenCalledTimes(1);
            expect(outcome.result.status).toBe('needs_code');
            expect(outcome.accountEmail).toBeNull();
            expect(proposalOf(outcome.token).subject).toBe(
                priceAlertSubject(SECRET, guestSubject(GUEST_ID))
            );
        });

        it('쿠키가 없으면 먼저 발급하고, 확인된 주소가 있을 수 없으므로 기존 흐름 없이 바로 코드 확인으로 넘긴다', async () => {
            const { deps, create, mintGuestId } = setup({
                memberId: null,
                guestId: null,
            });

            const outcome = await createFlow(deps, 'AAPL', 'support');

            expect(mintGuestId).toHaveBeenCalledTimes(1);
            expect(create).not.toHaveBeenCalled();
            expect(outcome.result.status).toBe('needs_code');
            expect(proposalOf(outcome.token).subject).toBe(
                priceAlertSubject(SECRET, guestSubject(GUEST_ID))
            );
        });

        it('쿠키를 발급하지 못하면 만들지 않는다', async () => {
            const { deps, create } = setup({
                memberId: null,
                guestId: null,
                minted: null,
            });

            const outcome = await createFlow(deps, 'AAPL', 'support');

            expect(outcome.result.status).toBe('unavailable');
            expect(create).not.toHaveBeenCalled();
        });
    });

    it('이메일 인증 전 회원이면 코드 확인 폼에 계정 주소를 채워 준다', async () => {
        const { deps } = setup({ created: { status: 'needs_code' } });

        const outcome = await createFlow(deps, 'AAPL', 'support');

        expect(outcome.result.status).toBe('needs_code');
        expect(outcome.accountEmail).toBe('me@example.com');
        expect(proposalOf(outcome.token).subject).toBe(
            priceAlertSubject(SECRET, MEMBER)
        );
    });

    it('한도·중복·속도 제한 같은 기존 흐름의 결과는 그대로 돌려주고 토큰은 내보내지 않는다', async () => {
        const { deps } = setup({ created: { status: 'limit_reached' } });

        const outcome = await createFlow(deps, 'AAPL', 'support');

        expect(outcome).toEqual({
            result: { status: 'limit_reached' },
            token: null,
            accountEmail: null,
        });
    });
});

describe('보인 가격과 다르면 만들지 않는다', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        readReference.mockResolvedValue({
            price: PRICE,
            quoteAt: NOW.toISOString(),
            referenceClose: 179,
        });
    });

    it.each(['resistance', 'support', 'invalidation'] as const)(
        '%s: 화면이 보인 가격이 서버 가격과 다르면 알림을 만들지 않고 만료로 답한다',
        async kind => {
            const { deps, create, mintGuestId } = setup({
                memberId: null,
                guestId: null,
            });

            const outcome = await createFlow(
                deps,
                'AAPL',
                kind,
                SHOWN[kind] + 1
            );

            expect(outcome).toEqual({
                result: { status: 'proposal_expired' },
                token: null,
                accountEmail: null,
            });
            expect(create).not.toHaveBeenCalled();
            expect(mintGuestId).not.toHaveBeenCalled();
        }
    );

    it('분석이 그 사이 새로 나와 가격이 바뀐 경우도 같다(보인 값은 옛 분석의 값)', async () => {
        const { deps, create } = setup({
            analysis: {
                ...STORED,
                actionRecommendation: {
                    ...STORED.actionRecommendation,
                    stopLoss: 165,
                },
            },
        });

        const outcome = await createFlow(deps, 'AAPL', 'invalidation', 168);

        expect(outcome.result.status).toBe('proposal_expired');
        expect(create).not.toHaveBeenCalled();
    });

    it('같은 가격이면 만든다', async () => {
        const { deps, create } = setup();

        const outcome = await createFlow(deps, 'AAPL', 'support');

        expect(outcome.result.status).toBe('created');
        expect(create).toHaveBeenCalledTimes(1);
    });
});

/** 옵션만 꺼낸다 — 한도 상태는 따로 검증한다. */
async function optionsOf(deps: ChartPriceAlertDeps) {
    const result = await listChartPriceAlertOptions(deps, 'AAPL');
    return result.status === 'ready' ? result.options : [];
}

describe('listChartPriceAlertOptions', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        readReference.mockResolvedValue({
            price: PRICE,
            quoteAt: NOW.toISOString(),
            referenceClose: 179,
        });
    });

    /** 카드 행이 쓰는 규칙(`buildConclusionModel`)을 core 함수로 그대로 재현한 기대값. */
    const clustered = clusterKeyLevels(
        validateKeyLevels(STORED.keyLevels as unknown as KeyLevels),
        PRICE
    );

    it('카드 행과 같은 값(클러스터링한 첫 지지·저항, 계획의 손절)을 고른다', async () => {
        const { deps } = setup();

        const options = await optionsOf(deps);

        expect(options).toEqual([
            { kind: 'resistance', price: clustered.resistance[0]?.price },
            { kind: 'support', price: clustered.support[0]?.price },
            { kind: 'invalidation', price: 168 },
        ]);
    });

    it('만들기는 같은 점검을 다시 해서 옵션에 보인 가격을 그대로 저장한다', async () => {
        const { deps, create } = setup();
        const options = await optionsOf(deps);

        for (const option of options) {
            create.mockClear();
            await createFlowWithShown(deps, 'AAPL', option.kind, option.price);
            const condition = proposalOf(
                create.mock.lastCall?.[0] ?? null
            ).condition;
            expect(condition).toMatchObject({ level: option.price });
        }
    });

    it('등급이 가격대를 가리면 지지·저항을 내놓지 않는다(저장된 값이 있어도)', async () => {
        const { deps } = setup({ tier: 'free' });

        const options = await optionsOf(deps);

        expect(options.map(option => option.kind)).not.toContain('resistance');
        expect(options.map(option => option.kind)).not.toContain('support');
    });

    it('약세면 흐름이 깨지는 가격을 내놓지 않는다', async () => {
        const { deps } = setup({ analysis: { ...STORED, trend: 'bearish' } });

        const options = await optionsOf(deps);

        expect(options.map(option => option.kind)).toEqual([
            'resistance',
            'support',
        ]);
    });

    it('규칙에 걸린 종류(시세의 ×0.5~×2 밖)는 내놓지 않는다', async () => {
        const { deps } = setup({
            analysis: {
                ...STORED,
                keyLevels: {
                    ...STORED.keyLevels,
                    resistance: [
                        { price: 400, strength: 'strong', reason: 'r' },
                    ],
                },
            },
        });

        const options = await optionsOf(deps);

        expect(options.map(option => option.kind)).toEqual([
            'support',
            'invalidation',
        ]);
    });

    it('이미 시세가 닿은 종류는 내놓지 않는다', async () => {
        readReference.mockResolvedValue({
            price: 165,
            quoteAt: NOW.toISOString(),
            referenceClose: 166,
        });
        const { deps } = setup();

        const options = await optionsOf(deps);

        expect(options.map(option => option.kind)).not.toContain(
            'invalidation'
        );
    });

    it.each([
        ['코인 등 알림을 못 거는 시장', { profile: 'crypto' as const }],
        ['최신 분석 없음', { analysis: null }],
    ])('%s이면 빈 목록이다', async (_name, overrides) => {
        const { deps } = setup(overrides);

        expect(await optionsOf(deps)).toEqual([]);
    });

    it('읽기 한도에 걸리면 빈 목록이 아니라 rate_limited로 답하고 아무것도 읽지 않는다', async () => {
        const { deps, latestAnalysis } = setup({ withinLimit: false });

        expect(await listChartPriceAlertOptions(deps, 'AAPL')).toEqual({
            status: 'rate_limited',
        });
        expect(latestAnalysis).not.toHaveBeenCalled();
        expect(readReference).not.toHaveBeenCalled();
    });

    it('시세를 못 읽으면 빈 목록이다', async () => {
        readReference.mockResolvedValue(null);
        const { deps } = setup();

        expect(await optionsOf(deps)).toEqual([]);
    });

    it('옵션을 읽는 동안 쿠키를 심거나 알림을 만들지 않는다', async () => {
        const { deps, create, mintGuestId } = setup({
            memberId: null,
            guestId: null,
        });

        await optionsOf(deps);

        expect(create).not.toHaveBeenCalled();
        expect(mintGuestId).not.toHaveBeenCalled();
    });
});
