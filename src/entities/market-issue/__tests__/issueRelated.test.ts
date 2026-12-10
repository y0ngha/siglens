import { describe, expect, it } from 'vitest';
import { MARKET_ISSUE_TOPIC_VALUES } from '@/shared/db/constants';
import { hasRelatedExpectations } from '../lib/issueRelated';

describe('hasRelatedExpectations', () => {
    it('통화정책과 핵심 지표 서프라이즈만 시장 기대로 잇는다', () => {
        const linked = MARKET_ISSUE_TOPIC_VALUES.filter(hasRelatedExpectations);

        expect(linked).toEqual(['monetary_policy', 'macro_surprise']);
    });
});
