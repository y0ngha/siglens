/**
 * 공개 API의 `get_company_filings`: (실물) executePublicTool → (실물) createToolExecutor → (실물) getCompanyFilingsTool까지
 * 타고, SEC·DB를 읽는 엔티티만 바꾼다.
 */
const { listFilings, readFiling } = vi.hoisted(() => ({
    listFilings: vi.fn(),
    readFiling: vi.fn(),
}));
vi.mock('@/entities/company-filings/server/getCompanyFilings', () => ({
    listCompanyFilings: listFilings,
    readCompanyFiling: readFiling,
}));
vi.mock('@/entities/llm-provider/api/agent/router', () => ({
    AGENT_MODEL: 'deepseek-v4.1-flash',
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { executePublicTool } from '@/app/api/v1/executePublicTool';
import { findPublicApiToolSpec } from '@/app/api/v1/publicApiTools';
import { PUBLIC_TOOL_TEXTS } from '@/app/api/v1/publicToolTexts';
import type { ApiKeyPrincipal } from '@/entities/siglens-api-key/model';
import { COMPANY_FILINGS_RESULT_NOTES } from '@/features/agent-tools/spec/resultNotes';
import { defined } from '@/shared/test-utils/defined';

const TOOL = 'get_company_filings';
const ACCESSION = '0001193125-26-461016';
const principal: ApiKeyPrincipal = {
    keyId: 'key-a',
    keyName: 'A',
    keyPrefix: 'slk_aaaaaa',
    userId: 'user-a',
    tier: 'member',
};
const run = (args: Record<string, unknown>) =>
    executePublicTool(
        defined(findPublicApiToolSpec(TOOL), 'public spec'),
        args,
        principal,
        'en',
        new AbortController().signal
    );

describe('공개 API의 get_company_filings', () => {
    beforeEach(() => {
        // 거부형 기본값: 명시하지 않은 호출은 테스트를 실패시킨다.
        listFilings.mockReset().mockRejectedValue(new Error('unexpected list'));
        readFiling.mockReset().mockRejectedValue(new Error('unexpected read'));
    });

    it.each([
        ['목록', { symbol: 'SPY' }, listFilings],
        ['읽기', { symbol: 'SPY', accession: ACCESSION }, readFiling],
    ])('펀드의 %s는 no_sec_filer와 펀드 note다', async (_mode, args, load) => {
        load.mockResolvedValue({ status: 'fund_not_covered' });
        expect(await run(args)).toEqual({
            ok: true,
            data: {
                symbol: 'SPY',
                available: false,
                reason: 'no_sec_filer',
                notes: [COMPANY_FILINGS_RESULT_NOTES.fund],
            },
            truncated: false,
        });
    });

    it('SEC 제출자가 아닌 크립토에는 note가 없다', async () => {
        listFilings.mockResolvedValue({ status: 'no_sec_filer' });
        expect(await run({ symbol: 'BTCUSD' })).toEqual({
            ok: true,
            data: {
                symbol: 'BTCUSD',
                available: false,
                reason: 'no_sec_filer',
            },
            truncated: false,
        });
    });

    it('설명은 펀드로 판정된 심볼이 notes와 함께 no_sec_filer를 받고, 알아보지 못한 펀드는 provider_failed일 수 있다고 말한다', () => {
        const description = PUBLIC_TOOL_TEXTS[TOOL]?.description;
        expect(description).toContain(
            'A symbol SIGLENS identifies as a fund (ETFs and ETNs) gets this reason with `notes` saying so'
        );
        expect(description).toContain(
            'a fund it does not identify can come back as `provider_failed`'
        );
    });
});
