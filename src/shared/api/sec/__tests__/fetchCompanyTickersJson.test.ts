import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    __resetSecThrottleForTests,
    fetchCompanyTickersJson,
} from '../secClient';

vi.mock('server-only', () => ({}));

const fetchSpy = vi.fn();

describe('fetchCompanyTickersJson', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        __resetSecThrottleForTests();
        fetchSpy.mockReset();
        vi.stubGlobal('fetch', fetchSpy);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('parses the ticker list', async () => {
        fetchSpy.mockResolvedValueOnce(new Response('{"0":{"ticker":"XYZ"}}'));
        const run = fetchCompanyTickersJson();
        await vi.runAllTimersAsync();
        expect(await run).toEqual({ 0: { ticker: 'XYZ' } });
    });

    it('returns null for a 404 instead of parsing it', async () => {
        fetchSpy.mockResolvedValueOnce(new Response('', { status: 404 }));
        const run = fetchCompanyTickersJson();
        await vi.runAllTimersAsync();
        expect(await run).toBeNull();
    });

    it('does not retry a server error when the caller sets maxRetries 0', async () => {
        fetchSpy.mockImplementation(
            async () => new Response('', { status: 503 })
        );
        const run = fetchCompanyTickersJson({ maxRetries: 0 });
        const assertion = expect(run).rejects.toMatchObject({ status: 503 });
        await vi.runAllTimersAsync();
        await assertion;
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
});
