const { track, claim, humanGate } = vi.hoisted(() => ({
    track: vi.fn(),
    claim: vi.fn(),
    humanGate: {
        interacted: false,
        pending: [] as (() => void)[],
    },
}));
vi.mock('@/shared/lib/funnel/trackFunnelEvent', () => ({
    trackFunnelEvent: track,
}));
vi.mock('@/shared/lib/funnel/shownDedupe', () => ({
    claimShownToday: claim,
}));
/**
 * jsdom 이벤트는 isTrusted=false라 실제 게이트를 열 수 없다(게이트 자체는 `onFirstInteraction` 테스트가 본다).
 * 이미 입력이 있었으면 즉시, 아니면 `interact()`가 부를 때 콜백을 실행하는 같은 계약으로 바꾼다.
 */
vi.mock('@/shared/lib/beacon', () => ({
    sendOnHumanInteraction: (send: () => void) => {
        if (humanGate.interacted) {
            send();
            return () => {};
        }
        humanGate.pending.push(send);
        return () => {
            humanGate.pending = humanGate.pending.filter(fn => fn !== send);
        };
    },
}));

// @vitest-environment jsdom
import { act, render } from '@testing-library/react';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    type Mock,
    vi,
} from 'vitest';
import { PRIVACY_POLICY_V19_EFFECTIVE_AT } from '@/shared/config/privacyPolicyV19';
import { useFunnelAnalysisSeen } from '../useFunnelAnalysisSeen';

function Probe({ eligible, symbol }: { eligible: boolean; symbol: string }) {
    const ref = useFunnelAnalysisSeen(eligible, symbol);
    return <dl ref={ref} data-testid="probe" />;
}

interface FakeEntry {
    isIntersecting: boolean;
    intersectionRatio: number;
}
type ObserverCallback = (entries: FakeEntry[]) => void;
interface FakeObserver {
    observe: Mock;
    disconnect: Mock;
}

const VISIBLE: FakeEntry = { isIntersecting: true, intersectionRatio: 1 };
/** 카드 머리만 걸친 상태 — 교차는 하지만 절반이 안 된다. */
const PEEKING: FakeEntry = { isIntersecting: true, intersectionRatio: 0.2 };
const HIDDEN: FakeEntry = { isIntersecting: false, intersectionRatio: 0 };

const AFTER_EFFECTIVE = new Date(
    Date.parse(PRIVACY_POLICY_V19_EFFECTIVE_AT) + 60_000
);

function interact(): void {
    humanGate.interacted = true;
    const pending = humanGate.pending;
    humanGate.pending = [];
    act(() => {
        for (const send of pending) send();
    });
}

describe('useFunnelAnalysisSeen', () => {
    let callbacks: ObserverCallback[];
    let options: (IntersectionObserverInit | undefined)[];
    let observers: FakeObserver[];

    function see(entry: FakeEntry): void {
        act(() => {
            for (const callback of callbacks) callback([entry]);
        });
    }

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(AFTER_EFFECTIVE);
        track.mockReset();
        claim.mockReset();
        claim.mockReturnValue(true);
        humanGate.interacted = false;
        humanGate.pending = [];
        callbacks = [];
        options = [];
        observers = [];
        vi.stubGlobal(
            'IntersectionObserver',
            class {
                constructor(
                    callback: ObserverCallback,
                    init?: IntersectionObserverInit
                ) {
                    callbacks.push(callback);
                    options.push(init);
                    observers.push(this);
                }
                observe = vi.fn();
                disconnect = vi.fn();
            }
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('절반 이상 보인 뒤 첫 신뢰 입력이 오면 한 번 보낸다', () => {
        render(<Probe eligible symbol="AAPL" />);
        expect(options).toEqual([{ threshold: 0.5 }]);

        see(VISIBLE);
        expect(track).not.toHaveBeenCalled();

        interact();
        expect(track).toHaveBeenCalledTimes(1);
        expect(track).toHaveBeenCalledWith('analysis_seen', {});
        expect(claim).toHaveBeenCalledWith('AAPL', 'seen');

        see(HIDDEN);
        see(VISIBLE);
        expect(track).toHaveBeenCalledTimes(1);
    });

    it('이미 입력이 있었으면 보이는 순간에 보낸다(순서는 상관없다)', () => {
        humanGate.interacted = true;
        render(<Probe eligible symbol="AAPL" />);
        expect(track).not.toHaveBeenCalled();

        see(VISIBLE);

        expect(track).toHaveBeenCalledTimes(1);
        expect(track).toHaveBeenCalledWith('analysis_seen', {});
    });

    it('붙인 요소를 관찰한다', () => {
        const { getByTestId } = render(<Probe eligible symbol="AAPL" />);

        expect(observers).toHaveLength(1);
        const [observer] = observers;
        expect(observer?.observe).toHaveBeenCalledWith(getByTestId('probe'));
    });

    it('정확히 절반 보이면 보인 것으로 친다', () => {
        humanGate.interacted = true;
        render(<Probe eligible symbol="AAPL" />);

        see({ isIntersecting: true, intersectionRatio: 0.5 });

        expect(track).toHaveBeenCalledWith('analysis_seen', {});
    });

    it('보이기만 하고 입력이 없으면 보내지 않는다', () => {
        render(<Probe eligible symbol="AAPL" />);
        see(VISIBLE);
        expect(track).not.toHaveBeenCalled();
    });

    it('입력이 있어도 절반이 안 보이면(PEEK 띠) 보내지 않는다', () => {
        humanGate.interacted = true;
        render(<Probe eligible symbol="AAPL" />);
        see(PEEKING);
        expect(track).not.toHaveBeenCalled();
    });

    it('보였다가 화면 밖으로 나간 뒤의 첫 입력은 세지 않는다', () => {
        render(<Probe eligible symbol="AAPL" />);
        see(VISIBLE);
        see(PEEKING);
        interact();
        expect(track).not.toHaveBeenCalled();
    });

    it('카드가 판정한 조건(eligible)이 거짓이면 관찰하지 않는다', () => {
        humanGate.interacted = true;
        render(<Probe eligible={false} symbol="AAPL" />);
        expect(callbacks).toHaveLength(0);
        expect(track).not.toHaveBeenCalled();
    });

    it('조건이 나중에 참이 되면 그때부터 관찰한다', () => {
        humanGate.interacted = true;
        const { rerender } = render(<Probe eligible={false} symbol="AAPL" />);
        rerender(<Probe eligible symbol="AAPL" />);
        see(VISIBLE);
        expect(track).toHaveBeenCalledTimes(1);
    });

    it('오늘 이미 보낸 종목이면 보내지 않는다', () => {
        claim.mockReturnValue(false);
        humanGate.interacted = true;
        render(<Probe eligible symbol="AAPL" />);
        see(VISIBLE);
        expect(claim).toHaveBeenCalledWith('AAPL', 'seen');
        expect(track).not.toHaveBeenCalled();
    });

    it('방침 v19 시행 전에는 관찰하지도 보내지도 않는다', () => {
        vi.setSystemTime(
            new Date(Date.parse(PRIVACY_POLICY_V19_EFFECTIVE_AT) - 1)
        );
        humanGate.interacted = true;
        render(<Probe eligible symbol="AAPL" />);
        expect(callbacks).toHaveLength(0);
        expect(claim).not.toHaveBeenCalled();
        expect(track).not.toHaveBeenCalled();
    });

    it('언마운트하면 관찰을 끊는다', () => {
        const { unmount } = render(<Probe eligible symbol="AAPL" />);
        const [observer] = observers;
        expect(observer?.disconnect).not.toHaveBeenCalled();

        unmount();

        expect(observer?.disconnect).toHaveBeenCalled();
    });

    it('언마운트하면 입력 대기를 멈춰 늦게 온 첫 입력으로 보내지 않는다', () => {
        const { unmount } = render(<Probe eligible symbol="AAPL" />);
        see(VISIBLE);
        expect(humanGate.pending).toHaveLength(1);

        unmount();
        expect(humanGate.pending).toHaveLength(0);
        interact();

        expect(track).not.toHaveBeenCalled();
    });

    it('IntersectionObserver가 없고 이미 입력이 있었으면 마운트하자마자 보낸다', () => {
        vi.unstubAllGlobals();
        vi.stubGlobal('IntersectionObserver', undefined);
        humanGate.interacted = true;

        render(<Probe eligible symbol="AAPL" />);

        expect(track).toHaveBeenCalledTimes(1);
        expect(track).toHaveBeenCalledWith('analysis_seen', {});
    });

    it('IntersectionObserver가 없으면 입력만으로 보낸다', () => {
        vi.unstubAllGlobals();
        vi.stubGlobal('IntersectionObserver', undefined);
        render(<Probe eligible symbol="AAPL" />);
        expect(track).not.toHaveBeenCalled();

        interact();

        expect(track).toHaveBeenCalledWith('analysis_seen', {});
    });
});
