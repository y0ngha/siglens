vi.mock('server-only', () => ({}));

const { mockGetUserTier, mockFindByUserAndProvider } = vi.hoisted(() => ({
    mockGetUserTier: vi.fn(),
    mockFindByUserAndProvider: vi.fn(),
}));

vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: {}, sql: () => null })),
}));

// DrizzleUserRepository는 @/entities/auth/api에서 직접 import되므로
// 해당 경로를 mock한다.
vi.mock('@/entities/auth/api', () => ({
    DrizzleUserRepository: vi.fn().mockImplementation(function () {
        return {};
    }),
}));

vi.mock('@/entities/user-tier/lib/getUserTier', () => ({
    getUserTier: (...args: unknown[]) => mockGetUserTier(...args),
}));

vi.mock('@/entities/api-key/api', async () => {
    const actual = await vi.importActual('@/entities/api-key/api');
    return {
        ...actual,
        DrizzleUserApiKeyRepository: vi.fn().mockImplementation(function () {
            return {
                findByUserAndProvider: mockFindByUserAndProvider,
            };
        }),
    };
});

import type { ModelId } from '@y0ngha/siglens-core';
import { LlmApiKeyDecryptionFailedError } from '@/entities/api-key/api';
import koMessages from '../../../../messages/ko.json';
import {
    resolveTierAndByok,
    resolveTierOnly,
    resolveReasoning,
    resolvePositionBucket,
    buildGateError,
    isKnownModelId,
} from '../byokGate';

const FREE_MODEL = 'gemini-3.5-flash-lite' as ModelId;
const PREMIUM_MODEL = 'claude-opus-5-5' as ModelId;
const UNKNOWN_MODEL = 'totally-not-a-model' as ModelId;

describe('resolveTierAndByok', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetUserTier.mockResolvedValue('free');
        mockFindByUserAndProvider.mockResolvedValue(null);
    });

    it('returns blocked invalid_model for unknown modelId', async () => {
        const result = await resolveTierAndByok(null, UNKNOWN_MODEL, 'ko');
        expect(result).toEqual({
            kind: 'blocked',
            error: expect.objectContaining({ code: 'invalid_model' }),
        });
        expect(mockGetUserTier).not.toHaveBeenCalled();
        expect(mockFindByUserAndProvider).not.toHaveBeenCalled();
    });

    it('returns allowed with tier=free when userId is null and model is free', async () => {
        const result = await resolveTierAndByok(null, FREE_MODEL, 'ko');
        expect(result).toEqual({ kind: 'allowed', tier: 'free' });
        expect(mockGetUserTier).not.toHaveBeenCalled();
        expect(mockFindByUserAndProvider).not.toHaveBeenCalled();
    });

    it('returns blocked tier_premium_blocked when userId is null and model is premium', async () => {
        const result = await resolveTierAndByok(null, PREMIUM_MODEL, 'ko');
        expect(result).toEqual({
            kind: 'blocked',
            error: expect.objectContaining({ code: 'tier_premium_blocked' }),
        });
        expect(mockFindByUserAndProvider).not.toHaveBeenCalled();
    });

    it('returns allowed without userApiKey for pro tier on premium model', async () => {
        mockGetUserTier.mockResolvedValue('pro');
        const result = await resolveTierAndByok('u1', PREMIUM_MODEL, 'ko');
        expect(result).toEqual({ kind: 'allowed', tier: 'pro' });
        expect(mockFindByUserAndProvider).not.toHaveBeenCalled();
    });

    it('returns allowed without userApiKey for non-pro tier on free model', async () => {
        mockGetUserTier.mockResolvedValue('member');
        const result = await resolveTierAndByok('u1', FREE_MODEL, 'ko');
        expect(result).toEqual({ kind: 'allowed', tier: 'member' });
        expect(mockFindByUserAndProvider).not.toHaveBeenCalled();
    });

    it('returns allowed with userApiKey for non-pro premium with BYOK record', async () => {
        mockGetUserTier.mockResolvedValue('free');
        mockFindByUserAndProvider.mockResolvedValue({ apiKey: 'sk-ant-byok' });
        const result = await resolveTierAndByok('u1', PREMIUM_MODEL, 'ko');
        expect(result).toEqual({
            kind: 'allowed',
            tier: 'free',
            userApiKey: 'sk-ant-byok',
        });
    });

    it('returns blocked tier_premium_blocked for non-pro premium without BYOK record', async () => {
        mockGetUserTier.mockResolvedValue('free');
        mockFindByUserAndProvider.mockResolvedValue(null);
        const result = await resolveTierAndByok('u1', PREMIUM_MODEL, 'ko');
        expect(result).toEqual({
            kind: 'blocked',
            error: expect.objectContaining({ code: 'tier_premium_blocked' }),
        });
    });

    it('returns blocked api_key_corrupted on LlmApiKeyDecryptionFailedError', async () => {
        mockGetUserTier.mockResolvedValue('free');
        mockFindByUserAndProvider.mockRejectedValue(
            new LlmApiKeyDecryptionFailedError('u1', 'anthropic')
        );
        const result = await resolveTierAndByok('u1', PREMIUM_MODEL, 'ko');
        expect(result).toEqual({
            kind: 'blocked',
            error: expect.objectContaining({ code: 'api_key_corrupted' }),
        });
    });

    it('rethrows unexpected non-decryption errors', async () => {
        mockGetUserTier.mockResolvedValue('free');
        const boom = new Error('db connection failed');
        mockFindByUserAndProvider.mockRejectedValue(boom);
        await expect(
            resolveTierAndByok('u1', PREMIUM_MODEL, 'ko')
        ).rejects.toThrow(boom);
    });

    it('rethrows getUserTier errors', async () => {
        const boom = new Error('db tier lookup failed');
        mockGetUserTier.mockRejectedValue(boom);
        await expect(
            resolveTierAndByok('u1', FREE_MODEL, 'ko')
        ).rejects.toThrow(boom);
    });
});

describe('buildGateError', () => {
    it('returns error with correct code and message', async () => {
        const err = await buildGateError('invalid_model', 'ko');
        expect(err.code).toBe('invalid_model');
        expect(typeof err.message).toBe('string');
        expect(err.message.length).toBeGreaterThan(0);
    });

    /**
     * 문구는 카탈로그에서 온다. 예전에는 이 모듈에 한국어 리터럴이 박혀 있어
     * ja·en 사용자가 한국어 게이트 메시지를 봤다 — SSE 경로와, 액션이 돌려주는
     * `{ status: 'error', error }`를 훅이 다시 던지는 경로 양쪽에서.
     */
    it('카탈로그 문구를 담는다(코드 문자열이 아니라)', async () => {
        const err = await buildGateError('tier_premium_blocked', 'ko');
        expect(err.message).toBe(
            koMessages.shared.lib.byokGate.tier_premium_blocked
        );
        expect(err.message).not.toBe('tier_premium_blocked');
    });

    it('ai_server_unstable은 모델을 바꾸라는 안내 문구다', async () => {
        const err = await buildGateError('ai_server_unstable', 'ko');
        expect(err.message).toBe(
            'AI 서버가 불안정해 분석하지 못했습니다. 우측 상단 톱니바퀴에서 모델을 변경해 주세요.'
        );
    });
});

describe('resolveTierOnly', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetUserTier.mockResolvedValue('member');
    });

    it('returns "free" for anonymous (null) userId without touching the DB', async () => {
        const tier = await resolveTierOnly(null);
        expect(tier).toBe('free');
        expect(mockGetUserTier).not.toHaveBeenCalled();
    });

    it('resolves the tier via getUserTier for a logged-in userId', async () => {
        const tier = await resolveTierOnly('u1');
        expect(tier).toBe('member');
        expect(mockGetUserTier).toHaveBeenCalledWith(
            { userId: 'u1' },
            expect.anything()
        );
    });
});

describe('resolveReasoning', () => {
    it('forces false for free tier even when the client requests true', () => {
        expect(resolveReasoning('free', true)).toBe(false);
    });

    it('forces false for free tier when the client omits reasoning', () => {
        expect(resolveReasoning('free')).toBe(false);
    });

    it('honors client true for member tier', () => {
        expect(resolveReasoning('member', true)).toBe(true);
    });

    it('honors client true for pro tier', () => {
        expect(resolveReasoning('pro', true)).toBe(true);
    });

    it('defaults to false for member tier when client omits reasoning', () => {
        expect(resolveReasoning('member')).toBe(false);
    });

    it('defaults to false for member tier when client explicitly sends false', () => {
        expect(resolveReasoning('member', false)).toBe(false);
    });
});

describe('resolvePositionBucket', () => {
    it('returns undefined for free tier even with valid avg/current prices', () => {
        expect(resolvePositionBucket('free', 100, 120)).toBeUndefined();
    });

    it('returns undefined when avgPrice is null (no holding)', () => {
        expect(resolvePositionBucket('member', null, 120)).toBeUndefined();
    });

    it('returns undefined when currentPrice is null (price read failed)', () => {
        expect(resolvePositionBucket('member', 100, null)).toBeUndefined();
    });

    it('returns the bucket for a member with a profitable holding', () => {
        expect(resolvePositionBucket('member', 100, 110)).toBe('profit');
    });

    it('returns the bucket for a pro tier with a deep-loss holding', () => {
        expect(resolvePositionBucket('pro', 100, 70)).toBe('deep-loss');
    });

    it('returns undefined when bucketizePosition itself cannot derive a bucket (non-positive avg)', () => {
        expect(resolvePositionBucket('member', 0, 120)).toBeUndefined();
    });
});

describe('isKnownModelId', () => {
    it('returns true for a known free model', () => {
        expect(isKnownModelId('gemini-3.5-flash-lite')).toBe(true);
    });

    it('returns true for a known premium model', () => {
        expect(isKnownModelId('claude-opus-5-5')).toBe(true);
    });

    it('returns false for an unknown model', () => {
        expect(isKnownModelId('totally-not-a-model')).toBe(false);
    });
});
