const { mockLaunched } = vi.hoisted(() => ({ mockLaunched: vi.fn() }));
vi.mock('@/shared/api/publicApiEnabled', () => ({
    isPublicApiEnabled: mockLaunched,
}));

import { isOwnerOnlyMode } from '@/app/api/v1/ownerOnlyMode';
import {
    findOwnerOnlyToolSpec,
    ownerOnlyToolSpecs,
} from '@/app/api/v1/ownerOnlyTools';
import {
    findPublicApiToolSpec,
    PUBLIC_API_EXCLUDED_TOOLS,
    publicApiToolSpecs,
} from '@/app/api/v1/publicApiTools';
import { SIGLENS_AGENT_TOOL_SET } from '@/features/agent-tools/spec/agentToolSet';

const OPENED = [
    'get_analyst_views',
    'get_etf_profile',
    'get_index_history_stats',
    'get_intraday_window_stats',
    'get_macro_quotes',
    'get_market_calendar',
    'get_market_expectations',
    'get_market_issue',
    'get_market_movers',
    'get_market_report',
    'get_my_watchlist',
    'get_price_stats',
    'get_swing_history',
    'get_theme_snapshot',
    'scan_symbols',
];
/** 부를 때마다 사이트가 돈을 내거나, 결과를 그릴 화면이 필요한 도구. */
const STILL_CLOSED = [
    'propose_price_alert',
    'show_chart',
    'web_search',
    'get_x_posts',
];

/** 연결한 모델이 스스로 할 수 있어 어디에도 열지 않는 도구. */
const LEFT_TO_THE_CLIENT = ['calculate'];

describe('지정 회원 전용 도구', () => {
    beforeEach(() => {
        mockLaunched.mockReset().mockReturnValue(false);
    });

    it('지정 회원 전용 상태에서 정해 둔 도구만 연다', () => {
        expect(isOwnerOnlyMode()).toBe(true);
        expect(
            ownerOnlyToolSpecs()
                .map(({ name }) => name)
                .toSorted()
        ).toEqual(OPENED);
        for (const name of OPENED)
            expect(findOwnerOnlyToolSpec(name)?.name).toBe(name);
    });

    it('전체 출시로 바뀌면 모두 닫힌다', () => {
        mockLaunched.mockReturnValue(true);
        expect(isOwnerOnlyMode()).toBe(false);
        expect(ownerOnlyToolSpecs()).toEqual([]);
        for (const name of OPENED)
            expect(findOwnerOnlyToolSpec(name)).toBeUndefined();
    });

    it('비용이 나가거나 화면이 필요한 도구는 이 상태에서도 열지 않는다', () => {
        for (const name of STILL_CLOSED)
            expect(findOwnerOnlyToolSpec(name)).toBeUndefined();
    });

    it('연결한 모델이 스스로 하는 계산은 이 상태의 MCP에도 나가지 않는다', () => {
        const opened = ownerOnlyToolSpecs().map(({ name }) => name);
        for (const name of LEFT_TO_THE_CLIENT) {
            expect(PUBLIC_API_EXCLUDED_TOOLS.has(name)).toBe(true);
            expect(opened).not.toContain(name);
            expect(findOwnerOnlyToolSpec(name)).toBeUndefined();
        }
    });

    it('공개 계약에는 섞이지 않는다', () => {
        const published = new Set(publicApiToolSpecs().map(({ name }) => name));
        for (const name of OPENED) {
            expect(PUBLIC_API_EXCLUDED_TOOLS.has(name)).toBe(true);
            expect(published.has(name)).toBe(false);
            expect(findPublicApiToolSpec(name)).toBeUndefined();
        }
    });

    it('공개 도구와 제외 목록에 없는 이름은 찾지 않는다', () => {
        expect(findOwnerOnlyToolSpec('get_quote')).toBeUndefined();
        expect(findOwnerOnlyToolSpec('no_such_tool')).toBeUndefined();
    });

    it('챗 모델용 지시를 걷어 낸 설명과 에이전트의 인자를 쓴다', () => {
        const agentSpecs = new Map(
            SIGLENS_AGENT_TOOL_SET.tools.map(tool => [tool.name, tool])
        );
        for (const { name, description, inputSchema } of ownerOnlyToolSpecs()) {
            const agent = agentSpecs.get(name);
            expect(description).not.toBe(agent?.description);
            // 사이트 안 챗의 턴 규칙, 로그인 안내, 답변 문체 지시는 여기서 뜻이 없다.
            expect(description).not.toMatch(/per turn|guest|[가-힣]/i);
            expect(Object.keys(inputSchema.properties)).toEqual(
                Object.keys(agent?.inputSchema.properties ?? {})
            );
            expect(inputSchema.required).toEqual(agent?.inputSchema.required);
        }
    });

    it('사용자 시간대가 없는 경로라 시간 구간의 기본이 거래소 시각임을 도구와 인자가 함께 말한다', () => {
        const spec = findOwnerOnlyToolSpec('get_intraday_window_stats');
        expect(spec?.description).toContain(
            'Clock times are in the time zone of the exchange unless `timeZone` says otherwise'
        );
        expect(spec?.inputSchema.properties.timeZone?.description).toMatch(
            /^exchange \(default\)/
        );
    });

    it('일정 도구는 관심종목이 API 키 주인의 것임을 말한다', () => {
        expect(
            findOwnerOnlyToolSpec('get_market_calendar')?.description
        ).toContain('the account that owns the API key');
    });

    it('설명이 가리키는 다른 도구는 실제로 부를 수 있다', () => {
        const callable = new Set(
            [...publicApiToolSpecs(), ...ownerOnlyToolSpecs()].map(
                ({ name }) => name
            )
        );
        for (const { description } of ownerOnlyToolSpecs())
            for (const [mentioned] of description.matchAll(
                /\b(?:get|run|search|scan|show)_[a-z_]+\b/g
            ))
                expect(callable).toContain(mentioned);
    });
});
