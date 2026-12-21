import { describe, expect, it } from 'vitest';
import type { PriceAlertStoredTerms } from '@/entities/mail-alert/model';
import { priceAlertOutcomeOf } from '../priceAlertOutcome';

const STORED: PriceAlertStoredTerms = {
    condition: { kind: 'close_below', level: 175 },
    expiresOn: '2026-12-28',
};

describe('priceAlertOutcomeOf', () => {
    it('아직 결과가 없으면 null', () => {
        expect(priceAlertOutcomeOf(undefined)).toBeNull();
    });

    it('만든 결과는 주소·소유·저장된 값을 그대로 옮긴다', () => {
        expect(
            priceAlertOutcomeOf({
                status: 'created',
                maskedEmail: 'm***@example.com',
                owner: 'guest',
                stored: STORED,
            })
        ).toEqual({
            kind: 'created',
            maskedEmail: 'm***@example.com',
            owner: 'guest',
            stored: STORED,
        });
    });

    it.each([
        'exists',
        'already_met',
        'limit_reached',
        'proposal_expired',
        'unavailable',
    ] as const)('%s는 같은 이름의 끝난 상태다', status => {
        expect(priceAlertOutcomeOf({ status })).toEqual({ kind: status });
    });

    it.each(['proposal_stale', 'invalid'] as const)(
        '%s는 만료와 같은 안내다',
        status => {
            expect(priceAlertOutcomeOf({ status })).toEqual({
                kind: 'proposal_expired',
            });
        }
    );

    it('코드 확인이 남았으면(needs_code) 끝난 상태가 아니다', () => {
        expect(priceAlertOutcomeOf({ status: 'needs_code' })).toBeNull();
    });

    it('한도에 걸린 요청(rate_limited)은 끝난 상태가 아니다', () => {
        expect(priceAlertOutcomeOf({ status: 'rate_limited' })).toBeNull();
    });
});
