// 생성 자리는 실물을 만료가 있는 가짜 Redis 위에서 돌린다.
vi.mock('@/shared/cache/redisClient', async () => {
    const { slotRedis } = await import('@/shared/test-utils/fakeSlotRedis');
    return { getRedisClient: vi.fn(() => slotRedis.client) };
});

import type { Redis } from '@upstash/redis';
import { getRedisClient } from '@/shared/cache/redisClient';
import { slotRedis } from '@/shared/test-utils/fakeSlotRedis';
import {
    createGenerationSlot,
    takeVisitorTurn,
    type GenerationLease,
} from '../generationSlot';

const KEY = 'test:a';
const slot = createGenerationSlot((id: string) => `test:${id}`, 600, '[test]');

/** 가짜 시계와 빈 Redis에서 시작하고, Redis 장애 로그를 가린다. */
function setUp(): void {
    vi.useFakeTimers({ toFake: ['Date'] });
    slotRedis.reset();
    vi.mocked(getRedisClient).mockImplementation(
        () => slotRedis.client as unknown as Redis
    );
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
}

function tearDown(): void {
    vi.useRealTimers();
    vi.restoreAllMocks();
}

/** 반드시 잡혀야 하는 자리. */
async function mustClaim(): Promise<GenerationLease> {
    const lease = await slot.claim('a');
    if (lease === null) throw new Error('expected a lease');
    return lease;
}

describe('createGenerationSlot', () => {
    beforeEach(setUp);
    afterEach(tearDown);

    it('잡으면 방문자 마감(10분)보다 긴 11분짜리 생성 중 표시가 서고, 다른 호출은 잡지 못한다', async () => {
        const lease = await mustClaim();

        expect(lease.isRecorded).toBe(true);
        expect(slotRedis.valueOf(KEY)).toMatch(/^generating:.+/);
        expect(slotRedis.secondsLeft(KEY)).toBe(660);
        await expect(slot.claim('a')).resolves.toBeNull();
        await expect(slot.read('a')).resolves.toMatchObject({
            state: 'generating',
        });
    });

    it('성공하면 정한 쿨다운으로 바꾼다', async () => {
        await (await mustClaim()).complete();

        expect(slotRedis.valueOf(KEY)).toBe('cooldown');
        expect(slotRedis.secondsLeft(KEY)).toBe(600);
    });

    it('실패하면 12분 대기로 바꾸고, 끝나면 다시 잡힌다', async () => {
        await (await mustClaim()).fail();

        expect(slotRedis.valueOf(KEY)).toBe('backoff');
        await expect(slot.claim('a')).resolves.toBeNull();
        vi.setSystemTime(Date.now() + 720_000);
        await expect(slot.claim('a')).resolves.not.toBeNull();
    });

    it('모델을 부르지 않고 끝나면 비운다', async () => {
        await (await mustClaim()).release();

        expect(slotRedis.valueOf(KEY)).toBeNull();
    });

    it.each(['complete', 'fail', 'release'] as const)(
        '표시가 만료돼 다른 사람이 잡은 뒤의 늦은 %s는 그 자리를 건드리지 않는다',
        async step => {
            const stale = await mustClaim();
            vi.setSystemTime(Date.now() + 660_000);
            await mustClaim();
            const next = slotRedis.valueOf(KEY);

            await stale[step]();

            expect(slotRedis.valueOf(KEY)).toBe(next);
            expect(slotRedis.secondsLeft(KEY)).toBe(660);
        }
    );

    it('쓰기가 막히면 적지 못한 자리로 허락하고, 뒤처리도 던지지 않는다', async () => {
        slotRedis.setWriteFailure(true);

        const lease = await mustClaim();

        expect(lease.isRecorded).toBe(false);
        await expect(lease.complete()).resolves.toBeUndefined();
        await expect(lease.fail()).resolves.toBeUndefined();
        await expect(lease.release()).resolves.toBeUndefined();
    });

    it('Redis 클라이언트가 없으면 적지 못한 자리로 허락하고, 장애 로그 없이 끝난다', async () => {
        vi.mocked(getRedisClient).mockReturnValue(null);

        const lease = await mustClaim();
        await lease.complete();
        await lease.fail();
        await lease.release();

        expect(lease.isRecorded).toBe(false);
        expect(console.error).not.toHaveBeenCalled();
    });

    it('자리를 적지 못하면 그 실패를 기록한다', async () => {
        slotRedis.setWriteFailure(true);

        await slot.claim('a');

        expect(vi.mocked(console.error).mock.calls).toEqual([
            [
                '[test] claim failed',
                expect.objectContaining({ message: 'write rejected' }),
            ],
        ]);
    });

    it.each(['complete', 'fail', 'release'] as const)(
        '%s가 상태를 바꾸지 못하면 그 실패를 기록한다',
        async step => {
            const lease = await mustClaim();
            slotRedis.setWriteFailure(true);

            await lease[step]();

            expect(vi.mocked(console.error).mock.calls).toEqual([
                [
                    '[test] transition failed',
                    expect.objectContaining({ message: 'write rejected' }),
                ],
            ]);
        }
    );

    it('빈 자리를 읽으면 쿨다운이 아니라 모르는 상태다', async () => {
        await expect(slot.read('a')).resolves.toEqual({
            state: 'unknown',
            value: null,
        });
    });

    it('Redis 클라이언트가 없을 때 읽어도 모르는 상태다', async () => {
        vi.mocked(getRedisClient).mockReturnValue(null);

        await expect(slot.read('a')).resolves.toEqual({
            state: 'unknown',
            value: null,
        });
    });

    it('상태를 읽지 못하면 모르는 상태로 돌려주고 그 실패를 기록한다', async () => {
        vi.spyOn(slotRedis.client, 'get').mockRejectedValue(new Error('down'));

        await expect(slot.read('a')).resolves.toEqual({
            state: 'unknown',
            value: null,
        });
        expect(vi.mocked(console.error).mock.calls).toEqual([
            [
                '[test] read failed',
                expect.objectContaining({ message: 'down' }),
            ],
        ]);
    });

    it('쿨다운은 읽은 값 그대로일 때만 넘겨받는다', async () => {
        slotRedis.seed(KEY, 'backoff', 60);

        await expect(slot.takeOver('a', 'cooldown')).resolves.toBeNull();
        expect(slotRedis.valueOf(KEY)).toBe('backoff');
    });
});

describe('takeVisitorTurn', () => {
    beforeEach(setUp);
    afterEach(tearDown);

    const turn = (saved: string | null) =>
        takeVisitorTurn(slot, 'a', async () => saved);

    it('자리를 잡으면 저장된 글이 있어도 만든다', async () => {
        await expect(turn('글')).resolves.toMatchObject({
            kind: 'generate',
            lease: { isRecorded: true },
        });
    });

    it.each([
        ['generating:other', { kind: 'join' }],
        ['backoff', { kind: 'stored', saved: null }],
    ])(
        '자리가 %s이면 저장된 글을 주고, 글이 없으면 %j다',
        async (value, empty) => {
            slotRedis.seed(KEY, value, 60);

            await expect(turn('글')).resolves.toEqual({
                kind: 'stored',
                saved: '글',
            });
            await expect(turn(null)).resolves.toEqual(empty);
            expect(slotRedis.valueOf(KEY)).toBe(value);
        }
    );

    it('상태를 읽지 못하면 만들지 않는다', async () => {
        slotRedis.seed(KEY, 'cooldown', 60);
        vi.spyOn(slotRedis.client, 'get').mockRejectedValue(new Error('down'));

        await expect(turn(null)).resolves.toEqual({
            kind: 'stored',
            saved: null,
        });
    });

    // 클라이언트는 옛 값 `1`을 숫자로 풀어 준다.
    it.each(['cooldown', '1', 1])(
        '쿨다운(%j)만 남고 글이 없을 때 함께 온 방문자 가운데 한 명만 만들고 나머지는 합친다',
        async value => {
            slotRedis.seed(KEY, value, 60);

            const turns = await Promise.all([
                turn(null),
                turn(null),
                turn(null),
            ]);

            expect(turns.map(({ kind }) => kind).toSorted()).toEqual([
                'generate',
                'join',
                'join',
            ]);
            expect(slotRedis.secondsLeft(KEY)).toBe(660);
        }
    );

    it.each([
        ['generating:other', { kind: 'join' }],
        ['backoff', { kind: 'stored', saved: null }],
    ])(
        '쿨다운을 읽은 뒤 %s로 바뀌었으면 넘겨받지 않는다',
        async (changed, expected) => {
            slotRedis.seed(KEY, 'cooldown', 60);

            await expect(
                takeVisitorTurn(slot, 'a', async () => {
                    slotRedis.seed(KEY, changed, 60);
                    return null;
                })
            ).resolves.toEqual(expected);
            expect(slotRedis.valueOf(KEY)).toBe(changed);
        }
    );
});
