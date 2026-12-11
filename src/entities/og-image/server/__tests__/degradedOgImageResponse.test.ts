import { describe, expect, it } from 'vitest';
import { degradedOgImageResponse } from '../degradedOgImageResponse';

describe('degradedOgImageResponse', () => {
    it('503과 Retry-After 300, no-store로 어디에도 굳지 않게 한다', () => {
        const response = degradedOgImageResponse();

        expect(response.status).toBe(503);
        expect(response.headers.get('retry-after')).toBe('300');
        expect(response.headers.get('cache-control')).toBe('no-store');
    });
});
