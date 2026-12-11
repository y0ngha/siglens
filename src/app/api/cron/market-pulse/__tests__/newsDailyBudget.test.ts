const mocks = vi.hoisted(() => ({
    getRedisClient: vi.fn(),
    get: vi.fn(),
    incrby: vi.fn(),
    expire: vi.fn(),
    exec: vi.fn(),
}));

vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: mocks.getRedisClient,
}));

import { createRedisNewsBudget } from '../newsDailyBudget';

const NOW = new Date('2026-12-10T23:50:00Z');
const KEY = 'market-pulse:news-analyzed:2026-12-10';

describe('createRedisNewsBudget', () => {
    const tx = {
        incrby: mocks.incrby,
        expire: mocks.expire,
        exec: mocks.exec,
    };

    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(console, 'error').mockImplementation(() => {});
        mocks.incrby.mockReturnValue(tx);
        mocks.expire.mockReturnValue(tx);
        mocks.getRedisClient.mockReturnValue({
            get: mocks.get,
            multi: () => tx,
        });
    });

    afterEach(() => vi.restoreAllMocks());

    it('UTC 날짜 키의 카운터를 읽는다', async () => {
        mocks.get.mockResolvedValue(123);

        await expect(createRedisNewsBudget().used(NOW)).resolves.toBe(123);
        expect(mocks.get).toHaveBeenCalledWith(KEY);
    });

    it('키가 없으면 0이고 문자열 숫자도 읽는다', async () => {
        const budget = createRedisNewsBudget();
        mocks.get.mockResolvedValueOnce(null).mockResolvedValueOnce('40');

        await expect(budget.used(NOW)).resolves.toBe(0);
        await expect(budget.used(NOW)).resolves.toBe(40);
    });

    it('다음 UTC 날짜에는 다른 키라 0부터 다시 센다', async () => {
        mocks.get.mockResolvedValue(0);

        await createRedisNewsBudget().used(new Date('2026-12-11T00:00:00Z'));

        expect(mocks.get).toHaveBeenCalledWith(
            'market-pulse:news-analyzed:2026-12-11'
        );
    });

    it('기록은 INCRBY와 36시간 TTL을 한 트랜잭션으로 보낸다', async () => {
        await createRedisNewsBudget().record(NOW, 6);

        expect(mocks.incrby).toHaveBeenCalledWith(KEY, 6);
        expect(mocks.expire).toHaveBeenCalledWith(KEY, 36 * 3600);
        expect(mocks.exec).toHaveBeenCalledTimes(1);
    });

    it('범위 없는 기록은 전체 카운터에 한 번만 더한다(같은 키를 두 번 세지 않는다)', async () => {
        await createRedisNewsBudget().record(NOW, 6);

        expect(mocks.incrby).toHaveBeenCalledTimes(1);
        expect(mocks.expire).toHaveBeenCalledTimes(1);
    });

    it('한국 몫은 한국 키를 읽고, 기록은 전체와 한국 키에 함께 더한다', async () => {
        mocks.get.mockResolvedValue(7);
        const budget = createRedisNewsBudget();

        await expect(budget.used(NOW, 'kr')).resolves.toBe(7);
        expect(mocks.get).toHaveBeenCalledWith(
            'market-pulse:news-analyzed:kr:2026-12-10'
        );

        await budget.record(NOW, 4, 'kr');

        expect(mocks.incrby).toHaveBeenCalledWith(KEY, 4);
        expect(mocks.incrby).toHaveBeenCalledWith(
            'market-pulse:news-analyzed:kr:2026-12-10',
            4
        );
        expect(mocks.exec).toHaveBeenCalledTimes(1);
    });

    it('보강이 0건이면 기록하지 않는다', async () => {
        await createRedisNewsBudget().record(NOW, 0);

        expect(mocks.exec).not.toHaveBeenCalled();
    });

    it('Redis가 없으면 used는 0이고 record는 아무것도 하지 않는다', async () => {
        mocks.getRedisClient.mockReturnValue(null);
        const budget = createRedisNewsBudget();

        await expect(budget.used(NOW)).resolves.toBe(0);
        await expect(budget.record(NOW, 3)).resolves.toBeUndefined();
    });

    it('Redis가 던지면 읽기는 0(상한 없이 tick 한도만), 쓰기는 삼킨다', async () => {
        mocks.get.mockRejectedValue(new Error('down'));
        mocks.exec.mockRejectedValue(new Error('down'));
        const budget = createRedisNewsBudget();

        await expect(budget.used(NOW)).resolves.toBe(0);
        await expect(budget.record(NOW, 3)).resolves.toBeUndefined();
        expect(console.error).toHaveBeenCalledTimes(2);
    });
});
