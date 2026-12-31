import { SESSION_WINDOW_SESSIONS } from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import {
    CALCULATION_ARGS,
    CALCULATION_KINDS,
} from '@/features/agent-tools/lib/calculator';
import {
    CALCULATE_RULE_LINE,
    CALCULATE_SPEC,
} from '@/features/agent-tools/spec/calculate';
import { GET_ETF_PROFILE_SPEC } from '@/features/agent-tools/spec/getEtfProfile';
import {
    GET_INTRADAY_WINDOW_STATS_SPEC,
    INTRADAY_WINDOW_RULE_LINE,
} from '@/features/agent-tools/spec/getIntradayWindowStats';
import { GET_MARKET_CALENDAR_SPEC } from '@/features/agent-tools/spec/getMarketCalendar';
import { GET_MARKET_MOVERS_SPEC } from '@/features/agent-tools/spec/getMarketMovers';
import { AGENT_TOOL_SPECS, buildAgentSystemPrompt } from './toolSetHarness';

/** 이 도구들의 설명 상한. 모델이 매 턴 읽는 글이라 짧게 묶는다. */
const DESCRIPTION_MAX_CHARS = 1_200;

const SPECS = [
    GET_ETF_PROFILE_SPEC,
    GET_MARKET_MOVERS_SPEC,
    GET_MARKET_CALENDAR_SPEC,
    GET_INTRADAY_WINDOW_STATS_SPEC,
    CALCULATE_SPEC,
];

const promptWithout = (...removed: string[]): string =>
    buildAgentSystemPrompt({
        locale: 'ko',
        guest: true,
        tools: AGENT_TOOL_SPECS.filter(tool => !removed.includes(tool.name)),
    });
/** 표에서 그 도구로 보내는 줄. 없으면 빈 문자열이다. */
const rowTo = (tool: string, ...removed: string[]): string =>
    promptWithout(...removed)
        .split('\n')
        .find(line => line.includes(`→ ${tool}`)) ?? '';

describe('도구 설명', () => {
    it.each(SPECS.map(spec => [spec.name, spec.description] as const))(
        '%s의 설명은 상한 안이다',
        (_name, description) => {
            expect(description.length).toBeLessThanOrEqual(
                DESCRIPTION_MAX_CHARS
            );
        }
    );

    it('calculate 설명과 스키마는 계산기가 받는 인자를 모두 말하고, 그 밖의 인자는 받지 않는다', () => {
        const names = new Set(
            CALCULATION_KINDS.flatMap(kind => {
                const { required, optional } = CALCULATION_ARGS[kind];
                expect(CALCULATE_SPEC.description).toContain(
                    `: ${required.join(', ')}${optional.length > 0 ? ` [, ${optional.join(', ')}]` : ''}`
                );
                return [...required, ...optional];
            })
        );
        expect(
            Object.keys(CALCULATE_SPEC.inputSchema.properties).toSorted()
        ).toEqual(['kind', ...names].toSorted());
    });

    it('시간 구간 도구의 sessions 범위는 core와 같다', () => {
        expect(
            GET_INTRADAY_WINDOW_STATS_SPEC.inputSchema.properties.sessions
        ).toMatchObject(
            (({ min, max }) => ({ minimum: min, maximum: max }))(
                SESSION_WINDOW_SESSIONS
            )
        );
    });
});

describe('라우팅 줄과 규칙 줄', () => {
    it('ETF의 구성과 구조는 get_etf_profile, 가격과 차트는 기존 줄이다', () => {
        const row = rowTo('get_etf_profile');
        for (const term of [
            'SOXL 구성 종목과 비중',
            '3배 레버리지 오래 들고 가도 돼?',
            'price, chart and outlook of an ETF stay with their own rows',
        ])
            expect(row).toContain(term);
    });

    it('한국 급등주는 이 턴에 쓸 수 있는 도구로만 보낸다', () => {
        expect(rowTo('get_market_movers')).toContain(
            "use get_market_overview with market 'kr', get_news, then web_search"
        );
        expect(rowTo('get_market_movers', 'web_search')).toContain(
            "use get_market_overview with market 'kr', get_news."
        );
        expect(
            rowTo(
                'get_market_movers',
                'get_market_overview',
                'get_news',
                'web_search'
            )
        ).toContain('say SIGLENS has no such list');
    });

    it.each([
        ['get_market_movers', 'scan_symbols', 'is the scan row'],
        [
            'get_market_calendar',
            'get_fundamentals',
            'is the get_fundamentals row',
        ],
        ['get_market_calendar', 'get_economy', 'are the get_economy row'],
        [
            'get_intraday_window_stats',
            'get_bars_indicators',
            'stay with get_bars_indicators',
        ],
        ['calculate', 'get_price_stats', 'is the price statistics row'],
    ])(
        '%s 줄은 %s가 있을 때만 그 경계를 말한다',
        (tool, neighbour, boundary) => {
            expect(rowTo(tool)).toContain(boundary);
            const without = rowTo(tool, neighbour);
            expect(without).not.toBe('');
            expect(without).not.toContain(boundary);
        }
    );

    it('도구가 없으면 줄, 규칙, 비회원 안내가 함께 빠진다', () => {
        const full = promptWithout();
        for (const [tool, guestText, rule] of [
            ['get_etf_profile', 'ETF holdings and fees, ', null],
            ['get_market_movers', 'top US movers, ', null],
            ['get_market_calendar', 'earnings, dividend and IPO dates, ', null],
            [
                'get_intraday_window_stats',
                'part-of-day volume, ',
                INTRADAY_WINDOW_RULE_LINE,
            ],
            ['calculate', 'a calculator, ', CALCULATE_RULE_LINE],
        ] as const) {
            expect(full).toContain(guestText);
            expect(rowTo(tool)).not.toBe('');
            const without = promptWithout(tool);
            expect(without).not.toContain(guestText);
            expect(rowTo(tool, tool)).toBe('');
            if (rule === null) continue;
            expect(full).toContain(rule);
            expect(without).not.toContain(rule);
        }
    });
});
