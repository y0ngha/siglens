import { runCloseWatchdog } from '../runCloseWatchdog';
import type { MarketPulseDeps } from '../types';

// 2026-12-10(목, EST): 마감 16:00 ET = 21:00 UTC. 90분 뒤 22:30 UTC.
const BEFORE_DUE = new Date('2026-12-10T22:29:00Z');
const DUE = new Date('2026-12-10T22:30:00Z');
const SATURDAY = new Date('2026-12-12T22:30:00Z');
// 반장일(2026-11-27 금, 13:00 ET = 18:00 UTC): 90분 뒤는 19:30 UTC지만 글 크론의 첫 두 tick(20:20·20:45)이 지나야 알린다.
const EARLY_CLOSE_BEFORE_DUE = new Date('2026-11-27T20:59:00Z');
const EARLY_CLOSE_DUE = new Date('2026-11-27T21:00:00Z');

function makeDeps(
    overrides: Partial<MarketPulseDeps['closeWatchdog']> = {}
): Pick<MarketPulseDeps, 'closeWatchdog' | 'notify'> {
    return {
        closeWatchdog: {
            isEnabled: () => true,
            hasCloseRow: vi.fn(async () => false),
            claimAlert: vi.fn(async () => true),
            releaseAlert: vi.fn(async () => {}),
            ...overrides,
        },
        notify: vi.fn(async () => true),
    };
}

describe('runCloseWatchdog', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('마감 90분이 지났는데 행이 없으면 세션 날짜를 담아 한 번 알린다', async () => {
        const deps = makeDeps();

        const result = await runCloseWatchdog(deps, DUE);

        expect(result).toEqual({
            status: 'ok',
            sessionDate: '2026-12-10',
            alerted: true,
        });
        expect(deps.closeWatchdog.claimAlert).toHaveBeenCalledWith(
            '2026-12-10'
        );
        expect(deps.notify).toHaveBeenCalledWith(
            expect.objectContaining({
                subject:
                    '[siglens] 2026-12-10 장이 끝난 지 90분이 넘었는데 글이 없어요',
            })
        );
    });

    it('90분이 되기 1분 전에는 보지도 않는다', async () => {
        const deps = makeDeps();

        const result = await runCloseWatchdog(deps, BEFORE_DUE);

        expect(result).toEqual({ status: 'skipped', reason: 'not-due' });
        expect(deps.closeWatchdog.hasCloseRow).not.toHaveBeenCalled();
    });

    it('반장일에는 글 크론이 쓸 기회를 가진 21:00 UTC부터 알린다', async () => {
        const early = makeDeps();
        const due = makeDeps();

        const before = await runCloseWatchdog(early, EARLY_CLOSE_BEFORE_DUE);
        const after = await runCloseWatchdog(due, EARLY_CLOSE_DUE);

        expect({ before, after }).toEqual({
            before: { status: 'skipped', reason: 'not-due' },
            after: {
                status: 'ok',
                sessionDate: '2026-11-27',
                alerted: true,
            },
        });
    });

    it('주말·휴장일에는 아무것도 하지 않는다', async () => {
        const deps = makeDeps();

        const result = await runCloseWatchdog(deps, SATURDAY);

        expect(result).toEqual({ status: 'skipped', reason: 'holiday' });
        expect(deps.notify).not.toHaveBeenCalled();
    });

    it('글 스위치가 꺼져 있으면 DB도 보지 않는다', async () => {
        const deps = makeDeps({ isEnabled: () => false });

        const result = await runCloseWatchdog(deps, DUE);

        expect(result).toEqual({ status: 'skipped', reason: 'disabled' });
        expect(deps.closeWatchdog.hasCloseRow).not.toHaveBeenCalled();
    });

    it('행이 있으면(실패·표만 나간 글 포함) 조용하다', async () => {
        const deps = makeDeps({ hasCloseRow: vi.fn(async () => true) });

        const result = await runCloseWatchdog(deps, DUE);

        expect(result).toMatchObject({ alerted: false });
        expect(deps.closeWatchdog.claimAlert).not.toHaveBeenCalled();
        expect(deps.notify).not.toHaveBeenCalled();
    });

    it('이미 알린 세션이면 다음 tick에 다시 보내지 않는다', async () => {
        const deps = makeDeps({ claimAlert: vi.fn(async () => false) });

        const result = await runCloseWatchdog(deps, DUE);

        expect(result).toMatchObject({ alerted: false });
        expect(deps.notify).not.toHaveBeenCalled();
    });

    it('메일이 나가지 못하면 자리를 돌려줘 다음 tick이 다시 시도한다', async () => {
        const deps = makeDeps();
        vi.mocked(deps.notify).mockResolvedValue(false);

        const result = await runCloseWatchdog(deps, DUE);

        expect(result).toMatchObject({ alerted: false });
        expect(deps.closeWatchdog.releaseAlert).toHaveBeenCalledWith(
            '2026-12-10'
        );
    });

    it('알림이 던져도 자리를 돌려주고 던지지 않는다', async () => {
        const deps = makeDeps();
        vi.mocked(deps.notify).mockRejectedValue(new Error('smtp'));

        const result = await runCloseWatchdog(deps, DUE);

        expect(result).toMatchObject({ alerted: false });
        expect(deps.closeWatchdog.releaseAlert).toHaveBeenCalledWith(
            '2026-12-10'
        );
    });

    it('DB가 던지면 failed로 돌려주고 던지지 않는다', async () => {
        const deps = makeDeps({
            hasCloseRow: vi.fn(async () => {
                throw new Error('db down');
            }),
        });

        const result = await runCloseWatchdog(deps, DUE);

        expect(result).toEqual({
            status: 'failed',
            error: 'close watchdog failed',
        });
    });
});
