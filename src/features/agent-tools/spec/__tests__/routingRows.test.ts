import { describe, expect, it } from 'vitest';
import { AGENT_ROUTING_ROWS } from '@/features/agent-tools/spec/routingRows';

/*
 * 희석·증자 행은 가용 도구 조합마다 문장이 달라진다. 실제 도구 모음에는 get_news가 늘 있어 프롬프트 해시 게이트가
 * 닿지 않는 갈래(뉴스 없음, 공시·뉴스 둘 다 없음)를 여기서 직접 렌더해 확인한다.
 */
const dilution = (...tools: string[]): string => {
    const available = new Set(tools);
    return (
        AGENT_ROUTING_ROWS.map(row =>
            typeof row.text === 'function' ? row.text(available) : row.text
        ).find(text => text.startsWith('Share dilution or offerings')) ?? ''
    );
};

describe('dilution routing row', () => {
    describe('when filings, news and search are all available', () => {
        it('pairs filings with news, then searches, and cites reports as reports', () => {
            const row = dilution(
                'get_investor_flows',
                'get_news',
                'web_search'
            );
            expect(row).toContain(
                '→ get_investor_flows and get_news for that symbol in the same step for a US stock'
            );
            expect(row).toContain('Give each filing date it returns');
            expect(row).toContain('call web_search in the next step');
            expect(row).toContain('never as a filing');
        });
    });

    describe('when only filings are available', () => {
        it('routes a US stock to filings with no search fallback and no report citing', () => {
            const row = dilution('get_investor_flows');
            expect(row).toContain('→ get_investor_flows for a US stock');
            expect(row).toContain('Give each filing date it returns');
            expect(row).not.toContain('web_search');
            expect(row).not.toContain('never as a filing');
        });
    });

    describe('when filings and search are available without news', () => {
        it('falls back to search after the filings and cites the search results', () => {
            const row = dilution('get_investor_flows', 'web_search');
            expect(row).toContain('→ get_investor_flows for a US stock');
            expect(row).toContain('call web_search in the next step');
            expect(row).toContain('never as a filing');
        });
    });

    describe('when only search is available', () => {
        it('routes straight to search with no next-step fallback and no filing sentence', () => {
            const row = dilution('web_search');
            expect(row).toContain('→ web_search.');
            expect(row).not.toContain('call web_search in the next step');
            expect(row).not.toContain('Give each filing date');
            expect(row).not.toContain('get_news');
            expect(row).toContain('never as a filing');
        });
    });

    describe('when none of the three tools is available', () => {
        it('drops the row', () => {
            expect(dilution('get_quote')).toBe('');
        });
    });
});
