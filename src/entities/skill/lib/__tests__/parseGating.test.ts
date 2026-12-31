import { describe, expect, it } from 'vitest';
import { parseGating } from '../parseGating';

describe('parseGating', () => {
    describe('event 게이팅', () => {
        // 인라인 배열 YAML 파서는 모든 원소를 문자열로 만들기 때문에 비문자열 trigger는
        // loadSkills 경로로는 parseGating 가드에 닿지 않는다. 원시 객체로 직접 검증한다.
        it('triggers에 비문자열 항목이 섞이면 gating undefined로 fail-open한다', () => {
            expect(
                parseGating({
                    tier: 'gated',
                    signal_kind: 'event',
                    triggers: ['rsi_oversold', 42],
                })
            ).toBeUndefined();
        });
    });

    describe('timeframes', () => {
        const event = {
            tier: 'gated',
            signal_kind: 'event',
            triggers: ['rsi_oversold'],
        };

        it('표준 순서로, 중복 없이 모든 tier에 싣는다', () => {
            const timeframes = ['1Day', '5Min', '1Day'];
            const expected = ['5Min', '1Day'];
            expect(parseGating({ tier: 'always_on', timeframes })).toEqual({
                tier: 'always_on',
                timeframes: expected,
            });
            expect(parseGating({ ...event, timeframes })).toEqual({
                tier: 'gated',
                signalKind: 'event',
                triggers: ['rsi_oversold'],
                timeframes: expected,
            });
            const state = { feature: 'hurst', predicate: 'level' };
            expect(
                parseGating({
                    tier: 'gated',
                    signal_kind: 'state',
                    state,
                    timeframes,
                })
            ).toEqual({
                tier: 'gated',
                signalKind: 'state',
                state,
                timeframes: expected,
            });
        });

        it.each([
            [undefined],
            [[]],
            ['1Day'],
            [['1Day', '1day']],
            [['1Month']],
            [[5]],
        ])('%j 이면 이 필드만 없고 나머지 게이팅은 남는다', timeframes => {
            expect(parseGating({ ...event, timeframes })).toStrictEqual({
                tier: 'gated',
                signalKind: 'event',
                triggers: ['rsi_oversold'],
            });
        });
    });
});
