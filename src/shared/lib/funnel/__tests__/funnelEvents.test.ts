import { describe, expect, it } from 'vitest';
import { SHAREABLE_KIND_VALUES } from '@/shared/db/constants';
import {
    FUNNEL_EVENTS,
    FUNNEL_GATES,
    FUNNEL_LAST_GATES,
    FUNNEL_NUDGE_CTAS,
    FUNNEL_NUDGE_KINDS,
    FUNNEL_NUDGE_VARIANTS,
    FUNNEL_PATHS,
    isFunnelEventPayload,
    METER_STATES,
    REPORT_ENABLED_SOURCES,
    SIGNUP_METHODS,
    WATCHLIST_MERGE_MAX,
    WATCHLIST_SOURCES,
} from '@/shared/lib/funnel/funnelEvents';

describe('카탈로그 상수', () => {
    it('카탈로그의 이벤트 13종을 전부 가진다', () => {
        expect([...FUNNEL_EVENTS].toSorted()).toEqual([
            'analysis_seen',
            'gate_clicked',
            'meter_clicked',
            'meter_shown',
            'nudge_clicked',
            'nudge_shown',
            'path_clicked',
            'report_enabled',
            'share_created',
            'share_opened',
            'signup_completed',
            'watchlist_added',
            'watchlist_merged',
        ]);
    });

    it('lastGate 후보는 게이트·넛지 종류·공개 띠 클릭의 합집합이다', () => {
        expect(FUNNEL_LAST_GATES).toEqual([
            ...FUNNEL_GATES,
            ...FUNNEL_NUDGE_KINDS,
            'meter_revealed',
        ]);
    });
});

describe('isFunnelEventPayload — 양성', () => {
    // 목록에서 빠지면 컴포넌트 테스트는 못 잡는다(그쪽은 trackFunnelEvent를 목으로 바꾼다).
    it('잠긴 시간 프레임 넛지(timeframe_nudge)의 노출·가입 클릭을 받는다', () => {
        expect(
            isFunnelEventPayload({
                event: 'nudge_shown',
                context: { kind: 'timeframe_nudge' },
            })
        ).toBe(true);
        expect(
            isFunnelEventPayload({
                event: 'nudge_clicked',
                context: { kind: 'timeframe_nudge', cta: 'signup' },
            })
        ).toBe(true);
        expect(
            isFunnelEventPayload({
                event: 'signup_completed',
                context: { method: 'oauth', lastGate: 'timeframe_nudge' },
            })
        ).toBe(true);
    });

    it.each(FUNNEL_NUDGE_KINDS)('nudge_shown kind=%s', kind => {
        expect(
            isFunnelEventPayload({ event: 'nudge_shown', context: { kind } })
        ).toBe(true);
    });

    it.each(FUNNEL_NUDGE_VARIANTS)(
        'anon_auto는 variant=%s를 허용한다',
        variant => {
            expect(
                isFunnelEventPayload({
                    event: 'nudge_shown',
                    context: { kind: 'anon_auto', variant },
                })
            ).toBe(true);
        }
    );

    it.each(FUNNEL_NUDGE_CTAS)('nudge_clicked cta=%s', cta => {
        expect(
            isFunnelEventPayload({
                event: 'nudge_clicked',
                context: { kind: 'rate_limit', cta },
            })
        ).toBe(true);
    });

    it.each(FUNNEL_GATES)('gate_clicked gate=%s', gate => {
        expect(
            isFunnelEventPayload({ event: 'gate_clicked', context: { gate } })
        ).toBe(true);
    });

    it('gate_clicked는 소진 카드 표식 meter=exhausted를 허용한다', () => {
        expect(
            isFunnelEventPayload({
                event: 'gate_clicked',
                context: { gate: 'locked_detail', meter: 'exhausted' },
            })
        ).toBe(true);
    });

    it.each(METER_STATES)('meter_shown state=%s', state => {
        expect(
            isFunnelEventPayload({ event: 'meter_shown', context: { state } })
        ).toBe(true);
    });

    it('meter_clicked state=revealed', () => {
        expect(
            isFunnelEventPayload({
                event: 'meter_clicked',
                context: { state: 'revealed' },
            })
        ).toBe(true);
    });

    it.each(SIGNUP_METHODS)(
        'signup_completed method=%s, lastGate=null',
        method => {
            expect(
                isFunnelEventPayload({
                    event: 'signup_completed',
                    context: { method, lastGate: null },
                })
            ).toBe(true);
        }
    );

    it.each(FUNNEL_LAST_GATES)('signup_completed lastGate=%s', lastGate => {
        expect(
            isFunnelEventPayload({
                event: 'signup_completed',
                context: { method: 'email', lastGate },
            })
        ).toBe(true);
    });

    it.each(WATCHLIST_SOURCES)('watchlist_added source=%s', source => {
        expect(
            isFunnelEventPayload({
                event: 'watchlist_added',
                context: { source },
            })
        ).toBe(true);
    });

    it.each([0, 1, WATCHLIST_MERGE_MAX])('watchlist_merged count=%d', count => {
        expect(
            isFunnelEventPayload({
                event: 'watchlist_merged',
                context: { count },
            })
        ).toBe(true);
    });

    it.each(REPORT_ENABLED_SOURCES)('report_enabled source=%s', source => {
        expect(
            isFunnelEventPayload({
                event: 'report_enabled',
                context: { source },
            })
        ).toBe(true);
    });
});

describe('isFunnelEventPayload — 음성', () => {
    it.each([null, 'x', 1, [], undefined])('객체가 아니면 거부: %p', value => {
        expect(isFunnelEventPayload(value)).toBe(false);
    });

    it('모르는 event를 거부한다', () => {
        expect(isFunnelEventPayload({ event: 'page_view', context: {} })).toBe(
            false
        );
    });

    it('최상위 여분 키를 거부한다', () => {
        expect(
            isFunnelEventPayload({
                event: 'gate_clicked',
                context: { gate: 'timeframe' },
                url: '/AAPL',
            })
        ).toBe(false);
    });

    it('context 여분 키를 거부한다 — 자유 텍스트가 섞일 통로다', () => {
        expect(
            isFunnelEventPayload({
                event: 'gate_clicked',
                context: { gate: 'timeframe', query: 'nvda' },
            })
        ).toBe(false);
    });

    it('meter 이벤트의 잘못된 state·여분 키를 거부한다', () => {
        for (const payload of [
            { event: 'meter_shown', context: { state: 'locked' } },
            { event: 'meter_shown', context: {} },
            {
                event: 'meter_shown',
                context: { state: 'revealed', symbol: 'A' },
            },
            { event: 'meter_clicked', context: { state: 'exhausted' } },
            {
                event: 'gate_clicked',
                context: { gate: 'locked_detail', meter: 'revealed' },
            },
            {
                event: 'gate_clicked',
                context: { gate: 'locked_detail', meter: null },
            },
        ]) {
            expect(isFunnelEventPayload(payload)).toBe(false);
        }
    });

    it('context가 배열이면 거부한다', () => {
        expect(
            isFunnelEventPayload({ event: 'gate_clicked', context: [] })
        ).toBe(false);
    });

    it('잘못된 enum 값을 거부한다', () => {
        expect(
            isFunnelEventPayload({
                event: 'gate_clicked',
                context: { gate: 'chat' },
            })
        ).toBe(false);
        expect(
            isFunnelEventPayload({
                event: 'nudge_clicked',
                context: { kind: 'rate_limit', cta: 'buy' },
            })
        ).toBe(false);
    });

    it('anon_auto가 아닌 kind에 variant가 붙으면 거부한다', () => {
        expect(
            isFunnelEventPayload({
                event: 'nudge_shown',
                context: { kind: 'rate_limit', variant: 'reasoning' },
            })
        ).toBe(false);
    });

    it('timeframe_nudge에 variant가 붙으면 거부한다 — variant는 anon_auto 전용이다', () => {
        expect(
            isFunnelEventPayload({
                event: 'nudge_shown',
                context: { kind: 'timeframe_nudge', variant: 'reasoning' },
            })
        ).toBe(false);
    });

    it('signup_completed는 lastGate 키가 없으면 거부한다', () => {
        expect(
            isFunnelEventPayload({
                event: 'signup_completed',
                context: { method: 'email' },
            })
        ).toBe(false);
    });

    it.each([-1, 1.5, WATCHLIST_MERGE_MAX + 1, '3'])(
        'watchlist_merged count=%p를 거부한다',
        count => {
            expect(
                isFunnelEventPayload({
                    event: 'watchlist_merged',
                    context: { count },
                })
            ).toBe(false);
        }
    );
});

describe.each(['share_created', 'share_opened'] as const)(
    '%s 이벤트',
    event => {
        it.each(SHAREABLE_KIND_VALUES)('shareKind=%s를 받는다', shareKind => {
            expect(
                isFunnelEventPayload({ event, context: { shareKind } })
            ).toBe(true);
        });

        it('kind 키는 거부한다(게이트 표에 섞이면 안 된다)', () => {
            expect(
                isFunnelEventPayload({ event, context: { kind: 'chart' } })
            ).toBe(false);
        });

        it('shareKind와 함께 온 여분 키(종목·id·URL)는 거부한다', () => {
            for (const extra of ['symbol', 'id', 'url']) {
                expect(
                    isFunnelEventPayload({
                        event,
                        context: { shareKind: 'chart', [extra]: 'x' },
                    })
                ).toBe(false);
            }
        });

        it('모르는 종류와 빠진 키를 거부한다', () => {
            expect(
                isFunnelEventPayload({ event, context: { shareKind: 'nope' } })
            ).toBe(false);
            expect(isFunnelEventPayload({ event, context: {} })).toBe(false);
            expect(
                isFunnelEventPayload({ event, context: { shareKind: 1 } })
            ).toBe(false);
        });
    }
);

describe('analysis_seen 이벤트', () => {
    it('빈 context만 받는다', () => {
        expect(
            isFunnelEventPayload({ event: 'analysis_seen', context: {} })
        ).toBe(true);
    });

    it('종목·시간 프레임·주소 같은 여분 키는 거부한다', () => {
        for (const extra of ['symbol', 'timeframe', 'url'])
            expect(
                isFunnelEventPayload({
                    event: 'analysis_seen',
                    context: { [extra]: 'x' },
                })
            ).toBe(false);
    });
});

describe('path_clicked 이벤트', () => {
    it.each(FUNNEL_PATHS)('path=%s를 받는다', path => {
        expect(
            isFunnelEventPayload({ event: 'path_clicked', context: { path } })
        ).toBe(true);
    });

    it('모르는 이동·빠진 키·여분 키·kind 키는 거부한다', () => {
        for (const context of [
            { path: 'news_symbol' },
            { path: 1 },
            {},
            { path: 'tab_chart', symbol: 'AAPL' },
            { kind: 'tab_chart' },
        ])
            expect(
                isFunnelEventPayload({ event: 'path_clicked', context })
            ).toBe(false);
    });
});
