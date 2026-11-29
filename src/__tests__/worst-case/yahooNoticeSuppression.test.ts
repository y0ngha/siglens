vi.mock('@y0ngha/siglens-core', () => ({
    isClaudeAdaptiveModelSpec: (s: { thinkingApi?: string }) =>
        s.thinkingApi === 'adaptive',
    isClaudeBudgetModelSpec: (s: { thinkingApi?: string }) =>
        s.thinkingApi === 'budget',
    isReasoningToggleable: () => true,
    getModelAccess: (m: string) =>
        m === 'claude-opus-5-5' || m === 'gpt-6.2-astra' ? 'byok' : 'free',
    supportsHardOff: () => true,
    resolveReasoningConfig: (
        modes: { off: unknown; on: unknown; default: string },
        r?: boolean
    ) => ((r ?? modes.default === 'on') ? modes.on : modes.off),
    mapExpirationsToSlots: vi.fn().mockReturnValue([]),
    sanitizeOptionsChain: vi.fn((chain: unknown) => chain),
}));

const mockConstructorArgs: unknown[] = [];

vi.mock('yahoo-finance2', () => ({
    default: class MockYahooFinance {
        options = vi.fn().mockResolvedValue({
            underlyingSymbol: 'AAPL',
            expirationDates: [],
            strikes: [],
            hasMiniOptions: false,
            quote: { regularMarketPrice: 175 },
            options: [],
        });

        constructor(opts?: unknown) {
            mockConstructorArgs.push(opts);
        }
    },
}));

describe('Yahoo Finance notice suppression', () => {
    it('constructs YahooFinance with suppressNotices config', async () => {
        await import('@/entities/options-chain/server/YahooOptionsAdapter');

        expect(mockConstructorArgs).toContainEqual(
            expect.objectContaining({
                suppressNotices: ['yahooSurvey'],
            })
        );
    });

    it('constructs YahooFinance with validation.logErrors disabled to suppress schema-validation noise', async () => {
        await import('@/entities/options-chain/server/YahooOptionsAdapter');

        // validation.logErrors: false prevents multi-line "Failed Yahoo Schema
        // validation … This may happen intermittently…" messages that the library
        // emits by default (logErrors: true in defaults.js) whenever a symbol probe
        // hits an empty or malformed options response.  The FailedYahooValidationError
        // is still thrown and caught by the adapter's catch block — only the log is
        // suppressed.
        expect(mockConstructorArgs).toContainEqual(
            expect.objectContaining({
                validation: expect.objectContaining({ logErrors: false }),
            })
        );
    });
});
