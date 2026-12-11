const { record, getClient } = vi.hoisted(() => ({
    record: vi.fn(),
    getClient: vi.fn(() => ({ db: { marker: 'db' } })),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/shared/db/client', () => ({ getDatabaseClient: getClient }));
vi.mock('../api/guideTopicDemandRepository', () => ({
    DrizzleGuideTopicDemandRepository: vi.fn().mockImplementation(function (
        db: unknown
    ) {
        return { record, db };
    }),
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EXPLAINER_TOPICS } from '@/entities/macro-explainer/lib/explainerTopics';
import { queryMatchesTopic } from '@/entities/macro-explainer/lib/selectExplainerTopic';
import { recordGuideTopicDemand } from '../api/recordGuideTopicDemand';

describe('recordGuideTopicDemand', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('큐레이션 주제에 닿는 질의는 질의 글자 없이 주제 키만 저장한다', async () => {
        record.mockResolvedValue(undefined);

        await expect(recordGuideTopicDemand('  CPI  뭐야')).resolves.toBe(1);

        expect(record).toHaveBeenCalledTimes(1);
        expect(record).toHaveBeenCalledWith(['cpi']);
    });

    it('저장소에는 주제 키 배열만 가고 질의 글자는 어떤 인자에도 들어 있지 않다', async () => {
        record.mockResolvedValue(undefined);
        const query = 'CPI 뭐야 내 이메일은 me@example.com';

        await recordGuideTopicDemand(query);

        const sent = JSON.stringify(record.mock.calls);
        expect(sent).not.toContain('me@example.com');
        expect(sent).not.toContain('뭐야');
    });

    it('한글 이름으로 물어도 같은 주제 키로 저장한다', async () => {
        record.mockResolvedValue(undefined);

        await recordGuideTopicDemand('소비자물가지수란');

        expect(record).toHaveBeenCalledWith(['cpi']);
    });

    it('질의가 여러 주제에 닿으면 각 주제 키를 모두 저장한다', async () => {
        record.mockResolvedValue(undefined);
        const [first, second] = EXPLAINER_TOPICS;
        const query = `${first?.key} ${second?.key}`;
        const expected = EXPLAINER_TOPICS.filter(topic =>
            queryMatchesTopic(query, topic)
        ).map(topic => topic.key);

        await expect(recordGuideTopicDemand(query)).resolves.toBe(
            expected.length
        );

        expect(expected.length).toBeGreaterThanOrEqual(2);
        expect(record).toHaveBeenCalledWith(expected);
    });

    it('어떤 큐레이션 주제에도 닿지 않는 질의는 저장하지 않고 DB에도 닿지 않는다', async () => {
        await expect(recordGuideTopicDemand('쌍바닥 패턴')).resolves.toBe(0);
        await expect(recordGuideTopicDemand('me@example.com')).resolves.toBe(0);

        expect(record).not.toHaveBeenCalled();
        expect(getClient).not.toHaveBeenCalled();
    });

    it('저장이 실패하면 던진다(호출한 도구가 잡는다)', async () => {
        record.mockRejectedValue(new Error('db down'));

        await expect(recordGuideTopicDemand('cpi')).rejects.toThrow('db down');
    });
});
