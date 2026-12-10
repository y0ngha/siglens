import { reportSnapshotOutcome } from '../snapshotAlert';
import type { SnapshotFailureTracker } from '../types';

const NOW = new Date('2026-12-10T12:00:00Z');

/** 실제 추적기와 같은 의미의 메모리 구현: 연속 실패 수와 날짜별 알림 자리. */
function memoryTracker(): SnapshotFailureTracker {
    let count = 0;
    const claimed = new Set<string>();
    return {
        recordSuccess: async () => {
            count = 0;
        },
        recordFailure: async () => ++count,
        claimDailyAlert: async now => {
            const day = now.toISOString().slice(0, 10);
            if (claimed.has(day)) return false;
            claimed.add(day);
            return true;
        },
        releaseDailyAlert: async now => {
            claimed.delete(now.toISOString().slice(0, 10));
        },
    };
}

describe('reportSnapshotOutcome', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    const fail = (tracker: SnapshotFailureTracker, notify = vi.fn()) =>
        reportSnapshotOutcome({
            ok: false,
            now: NOW,
            detail: 'no quotes fetched',
            tracker,
            notify,
        });

    it('3번 연속 실패까지는 메일이 없고 4번째에 한 통 간다', async () => {
        const tracker = memoryTracker();
        const notify = vi.fn().mockResolvedValue(true);

        for (let i = 0; i < 3; i += 1) await fail(tracker, notify);
        expect(notify).not.toHaveBeenCalled();

        const sent = await fail(tracker, notify);

        expect(sent).toBe(true);
        expect(notify).toHaveBeenCalledTimes(1);
        expect(notify).toHaveBeenCalledWith(
            expect.objectContaining({
                subject: '[siglens] 시장 시세 수집에 1시간째 문제가 있어요',
                text: expect.stringMatching(
                    /4번 연속[\s\S]*no quotes fetched[\s\S]*\[market-pulse\]/
                ),
            })
        );
    });

    it('같은 날 5번째·6번째 실패에는 다시 보내지 않는다', async () => {
        const tracker = memoryTracker();
        const notify = vi.fn().mockResolvedValue(true);

        for (let i = 0; i < 8; i += 1) await fail(tracker, notify);

        expect(notify).toHaveBeenCalledTimes(1);
    });

    it('다음 날에도 계속 실패하면 하루에 한 번 다시 보낸다', async () => {
        const tracker = memoryTracker();
        const notify = vi.fn().mockResolvedValue(true);
        for (let i = 0; i < 4; i += 1) await fail(tracker, notify);

        await reportSnapshotOutcome({
            ok: false,
            now: new Date('2026-12-11T00:00:00Z'),
            detail: 'x',
            tracker,
            notify,
        });

        expect(notify).toHaveBeenCalledTimes(2);
    });

    it('중간에 한 번 성공하면 연속 횟수가 0부터 다시 센다', async () => {
        const tracker = memoryTracker();
        const notify = vi.fn().mockResolvedValue(true);
        for (let i = 0; i < 3; i += 1) await fail(tracker, notify);

        await reportSnapshotOutcome({
            ok: true,
            now: NOW,
            detail: '',
            tracker,
            notify,
        });
        for (let i = 0; i < 3; i += 1) await fail(tracker, notify);

        expect(notify).not.toHaveBeenCalled();
    });

    it('사유가 비어 있으면 메일 본문에 빈 줄을 넣지 않는다', async () => {
        const tracker = memoryTracker();
        const notify = vi.fn().mockResolvedValue(true);
        const failEmpty = () =>
            reportSnapshotOutcome({
                ok: false,
                now: NOW,
                detail: '',
                tracker,
                notify,
            });
        for (let i = 0; i < 4; i += 1) await failEmpty();

        expect(notify).toHaveBeenCalledTimes(1);
        expect(notify).toHaveBeenCalledWith(
            expect.objectContaining({
                text: expect.stringMatching(/^[^\n]+\n[^\n]+$/),
                html: expect.not.stringContaining('<p></p>'),
            })
        );
    });

    it('메일 전송이 던지면 자리를 돌려주고 false를 돌려준다', async () => {
        const tracker = memoryTracker();
        const release = vi.spyOn(tracker, 'releaseDailyAlert');
        const notify = vi.fn().mockRejectedValue(new Error('smtp down'));
        for (let i = 0; i < 3; i += 1) await fail(tracker, notify);

        expect(await fail(tracker, notify)).toBe(false);
        expect(release).toHaveBeenCalledTimes(1);
    });

    it('수신 주소가 없어 메일이 수락되지 않으면 false를 돌려준다', async () => {
        const tracker = memoryTracker();
        const notify = vi.fn().mockResolvedValue(false);
        for (let i = 0; i < 3; i += 1) await fail(tracker, notify);

        expect(await fail(tracker, notify)).toBe(false);
    });

    it('메일이 수락되지 않으면 하루 자리를 돌려줘 다음 tick이 다시 보낸다', async () => {
        const tracker = memoryTracker();
        const notify = vi
            .fn()
            .mockResolvedValueOnce(false)
            .mockResolvedValueOnce(true);
        for (let i = 0; i < 3; i += 1) await fail(tracker, notify);

        const first = await fail(tracker, notify);
        const second = await fail(tracker, notify);

        expect(first).toBe(false);
        expect(second).toBe(true);
        expect(notify).toHaveBeenCalledTimes(2);
    });

    it('전송이 던져도 하루 자리를 돌려주고 던지지 않는다', async () => {
        const tracker = memoryTracker();
        const release = vi.spyOn(tracker, 'releaseDailyAlert');
        const notify = vi.fn().mockRejectedValue(new Error('smtp down'));
        for (let i = 0; i < 3; i += 1) await fail(tracker, notify);

        await expect(fail(tracker, notify)).resolves.toBe(false);

        expect(release).toHaveBeenCalledTimes(1);
    });

    it('메일이 나가면 하루 자리를 돌려주지 않는다', async () => {
        const tracker = memoryTracker();
        const release = vi.spyOn(tracker, 'releaseDailyAlert');
        const notify = vi.fn().mockResolvedValue(true);
        for (let i = 0; i < 4; i += 1) await fail(tracker, notify);

        expect(release).not.toHaveBeenCalled();
    });

    it('추적기나 전송이 던져도 던지지 않는다', async () => {
        const tracker: SnapshotFailureTracker = {
            recordSuccess: vi.fn(),
            recordFailure: vi.fn().mockRejectedValue(new Error('redis down')),
            claimDailyAlert: vi.fn(),
            releaseDailyAlert: vi.fn(),
        };

        await expect(fail(tracker)).resolves.toBe(false);
        expect(console.error).toHaveBeenCalledWith(
            '[market-pulse] alert failed:',
            expect.objectContaining({ message: 'redis down' })
        );
    });

    it('운영자 메일 HTML에서 사유를 이스케이프한다', async () => {
        const tracker = memoryTracker();
        const notify = vi.fn().mockResolvedValue(true);
        for (let i = 0; i < 3; i += 1) await fail(tracker, notify);

        await reportSnapshotOutcome({
            ok: false,
            now: NOW,
            detail: '<b>x</b>',
            tracker,
            notify,
        });

        expect(notify).toHaveBeenCalledWith(
            expect.objectContaining({
                html: expect.stringContaining('&lt;b&gt;x&lt;/b&gt;'),
            })
        );
    });
});
