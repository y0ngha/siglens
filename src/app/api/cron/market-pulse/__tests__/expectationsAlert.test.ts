import type { StaleSource } from '@/entities/market-expectations/lib/sourceHealth';
import { reportStaleSources } from '../expectationsAlert';
import type { ExpectationsDeps, OperatorNotifier } from '../types';

const okNotifier = () =>
    vi.fn(async (_message: Parameters<OperatorNotifier>[0]) => true);

const NOW = new Date('2026-12-11T12:05:00Z');
const STALE: StaleSource[] = [
    { group: 'zq', hours: 27.4 },
    { group: 'kalshi', hours: 25 },
];

function makeSlot(claimed = true): ExpectationsDeps['alertSlot'] & {
    claim: ReturnType<typeof vi.fn>;
    release: ReturnType<typeof vi.fn>;
} {
    return {
        claim: vi.fn(async () => claimed),
        release: vi.fn(async () => {}),
    };
}

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe('reportStaleSources', () => {
    it('낡은 소스가 없으면 자리도 잡지 않는다', async () => {
        const slot = makeSlot();
        const notify = okNotifier();

        const sent = await reportStaleSources({
            stale: [],
            now: NOW,
            slot,
            notify,
        });

        expect(sent).toBe(false);
        expect(slot.claim).not.toHaveBeenCalled();
        expect(notify).not.toHaveBeenCalled();
    });

    it('소스 이름과 지난 시간(내림)을 한 통에 담는다', async () => {
        const notify = okNotifier();

        const sent = await reportStaleSources({
            stale: STALE,
            now: NOW,
            slot: makeSlot(),
            notify,
        });

        expect(sent).toBe(true);
        expect(notify).toHaveBeenCalledWith(
            expect.objectContaining({
                text: expect.stringContaining(
                    '연방기금 선물(ZQ): 마지막 정상 이후 27시간째'
                ),
            })
        );
        expect(notify).toHaveBeenCalledWith(
            expect.objectContaining({
                text: expect.stringContaining(
                    'Kalshi: 마지막 정상 이후 25시간째'
                ),
                html: expect.stringContaining('<p>'),
            })
        );
    });

    it('부분 소스는 빠진 시리즈 이름과 그 시리즈의 시간만 적는다', async () => {
        const notify = okNotifier();

        await reportStaleSources({
            stale: [{ group: 'fred', part: 'T10YIE', hours: 45.2 }],
            now: NOW,
            slot: makeSlot(),
            notify,
        });

        expect(notify).toHaveBeenCalledWith(
            expect.objectContaining({
                text: expect.stringContaining(
                    'FRED T10YIE: 마지막 정상 이후 45시간째'
                ),
            })
        );
        expect(console.log).toHaveBeenCalledWith(
            expect.stringContaining('(fred:T10YIE)')
        );
    });

    it('메일이 나가면 자리를 돌려주지 않는다(하루 한 통)', async () => {
        const slot = makeSlot();

        const sent = await reportStaleSources({
            stale: STALE,
            now: NOW,
            slot,
            notify: okNotifier(),
        });

        expect(sent).toBe(true);
        expect(slot.release).not.toHaveBeenCalled();
    });

    it('메일이 거절되면 자리를 돌려주고 false를 돌려준다', async () => {
        const slot = makeSlot();

        const sent = await reportStaleSources({
            stale: STALE,
            now: NOW,
            slot,
            notify: vi.fn(async () => false),
        });

        expect(sent).toBe(false);
        expect(slot.release).toHaveBeenCalledWith(NOW);
    });

    it('오늘 자리가 이미 잡혀 있으면 보내지 않는다', async () => {
        const notify = okNotifier();

        const sent = await reportStaleSources({
            stale: STALE,
            now: NOW,
            slot: makeSlot(false),
            notify,
        });

        expect(sent).toBe(false);
        expect(notify).not.toHaveBeenCalled();
    });

    it('메일 전송이 던지면 자리를 돌려주고 던지지 않는다', async () => {
        const slot = makeSlot();

        const sent = await reportStaleSources({
            stale: STALE,
            now: NOW,
            slot,
            notify: vi.fn(
                async (
                    _message: Parameters<OperatorNotifier>[0]
                ): Promise<boolean> => {
                    throw new Error('smtp down');
                }
            ),
        });

        expect(sent).toBe(false);
        expect(slot.release).toHaveBeenCalledWith(NOW);
    });

    it('자리 잡기가 던져도 던지지 않는다', async () => {
        const slot = makeSlot();
        slot.claim.mockRejectedValue(new Error('redis down'));
        const notify = okNotifier();

        const sent = await reportStaleSources({
            stale: STALE,
            now: NOW,
            slot,
            notify,
        });

        expect(sent).toBe(false);
        expect(notify).not.toHaveBeenCalled();
    });
});
