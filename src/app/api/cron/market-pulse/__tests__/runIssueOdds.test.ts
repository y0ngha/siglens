import { describe, expect, it, vi } from 'vitest';
import { expectation } from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import type { IssueOddsLinks } from '@/entities/market-expectations/lib/issueOddsMatch';
import { runIssueOdds } from '../runIssueOdds';
import type { IssueOddsDeps, IssuesDeps } from '../types';

const NOW = new Date('2026-12-10T12:20:00Z');

const SHUTDOWN_MARKET = expectation({
    family: 'event_odds',
    subject: 'event-shutdown:2026-12-12',
    question: 'Government shutdown on Dec 12, 2026?',
    outcomes: [
        { key: 'yes', label: 'Yes', prob: 0.1 },
        { key: 'no', label: 'No', prob: 0.9 },
    ],
    resolvesAt: '2026-12-12T15:00:00.000Z',
});

const SHUTDOWN_ISSUE = {
    slug: 'us-shutdown-20261210',
    titleKo: '미국 연방정부 셧다운 위기',
    eventKey: 'us-government-shutdown-2026',
    topic: 'fiscal',
    firstSeen: '2026-12-09T00:00:00.000Z',
    lastSeen: '2026-12-10T10:00:00.000Z',
};
const UNRELATED_ISSUE = {
    slug: 'bank-run-20261210',
    titleKo: '지역은행 예금 인출',
    eventKey: 'us-regional-bank-run-2026-12',
    topic: 'financial_system',
    firstSeen: '2026-12-09T00:00:00.000Z',
    lastSeen: '2026-12-10T10:00:00.000Z',
};

function makeDeps(
    overrides: Partial<IssueOddsDeps> = {},
    enabled = true
): { issues: Pick<IssuesDeps, 'isEnabled'>; issueOdds: IssueOddsDeps } {
    return {
        issues: { isEnabled: () => enabled },
        issueOdds: {
            listActive: vi.fn(async () => [SHUTDOWN_ISSUE]),
            readEventOdds: vi.fn(async () => [SHUTDOWN_MARKET]),
            store: {
                read: vi.fn(async (): Promise<IssueOddsLinks | null> => null),
                write: vi.fn(async () => true),
                touch: vi.fn(async () => true),
            },
            revalidate: vi.fn(),
            ...overrides,
        },
    };
}

describe('runIssueOdds', () => {
    it('이슈 단계가 꺼져 있으면 아무것도 읽지 않는다', async () => {
        const deps = makeDeps({}, false);

        expect(await runIssueOdds(deps, NOW)).toEqual({
            status: 'skipped',
            reason: 'issues-disabled',
        });
        expect(deps.issueOdds.listActive).not.toHaveBeenCalled();
    });

    it('맞는 시장을 이슈 슬러그 키에 원래 질문과 함께 쓰고 그 이슈만 무효화한다', async () => {
        const deps = makeDeps({
            listActive: vi.fn(async () => [SHUTDOWN_ISSUE, UNRELATED_ISSUE]),
        });

        const result = await runIssueOdds(deps, NOW);

        expect(result).toEqual({
            status: 'ok',
            issues: 2,
            updated: 1,
            failed: 0,
        });
        expect(deps.issueOdds.store.write).toHaveBeenCalledTimes(1);
        expect(deps.issueOdds.store.write).toHaveBeenCalledWith(
            'us-shutdown-20261210',
            {
                updatedAt: NOW.toISOString(),
                links: [
                    {
                        source: 'kalshi',
                        subject: 'event-shutdown:2026-12-12',
                        question: 'Government shutdown on Dec 12, 2026?',
                        score: 2,
                    },
                ],
            }
        );
        expect(deps.issueOdds.revalidate).toHaveBeenCalledTimes(1);
        expect(deps.issueOdds.revalidate).toHaveBeenCalledWith(
            'us-shutdown-20261210'
        );
    });

    it('이음이 그대로면 쓰지도 무효화하지도 않는다', async () => {
        const deps = makeDeps();
        vi.mocked(deps.issueOdds.store.read).mockResolvedValue({
            updatedAt: '2026-12-10T12:05:00.000Z',
            links: [
                {
                    source: 'kalshi',
                    subject: 'event-shutdown:2026-12-12',
                    question: 'Government shutdown on Dec 12, 2026?',
                    score: 2,
                },
            ],
        });

        const result = await runIssueOdds(deps, NOW);

        expect(result).toMatchObject({ status: 'ok', updated: 0 });
        expect(deps.issueOdds.store.write).not.toHaveBeenCalled();
        expect(deps.issueOdds.revalidate).not.toHaveBeenCalled();
        // 쓰지 않아도 키의 TTL은 다시 건다(이슈가 며칠 이어져도 이음이 만료되지 않는다).
        expect(deps.issueOdds.store.touch).toHaveBeenCalledWith(
            'us-shutdown-20261210'
        );
    });

    it('저장된 이음이 아직 없고 이을 시장도 없으면 TTL을 건드리지 않는다', async () => {
        const deps = makeDeps({ readEventOdds: vi.fn(async () => []) });

        await runIssueOdds(deps, NOW);

        expect(deps.issueOdds.store.write).not.toHaveBeenCalled();
        expect(deps.issueOdds.store.touch).not.toHaveBeenCalled();
    });

    it('시장이 사라지면 빈 이음으로 덮어 페이지에서 내린다', async () => {
        const deps = makeDeps({ readEventOdds: vi.fn(async () => []) });
        vi.mocked(deps.issueOdds.store.read).mockResolvedValue({
            updatedAt: '2026-12-10T12:05:00.000Z',
            links: [
                {
                    source: 'kalshi',
                    subject: 'event-shutdown:2026-12-12',
                    question: 'Government shutdown on Dec 12, 2026?',
                    score: 2,
                },
            ],
        });

        const result = await runIssueOdds(deps, NOW);

        expect(result).toMatchObject({ status: 'ok', updated: 1 });
        expect(deps.issueOdds.store.write).toHaveBeenCalledWith(
            'us-shutdown-20261210',
            { updatedAt: NOW.toISOString(), links: [] }
        );
        expect(deps.issueOdds.revalidate).toHaveBeenCalledTimes(1);
    });

    it('최신 사건 확률을 못 읽었으면(null) 이음을 건드리지 않고 단계를 건너뛴다', async () => {
        const deps = makeDeps({ readEventOdds: vi.fn(async () => null) });
        vi.mocked(deps.issueOdds.store.read).mockResolvedValue({
            updatedAt: '2026-12-10T12:05:00.000Z',
            links: [
                {
                    source: 'kalshi',
                    subject: 'event-shutdown:2026-12-12',
                    question: 'Government shutdown on Dec 12, 2026?',
                    score: 2,
                },
            ],
        });

        expect(await runIssueOdds(deps, NOW)).toEqual({
            status: 'skipped',
            reason: 'event-odds-unavailable',
        });
        expect(deps.issueOdds.store.read).not.toHaveBeenCalled();
        expect(deps.issueOdds.store.write).not.toHaveBeenCalled();
        expect(deps.issueOdds.revalidate).not.toHaveBeenCalled();
    });

    it('쓰지 못했으면(저장소 없음) 무효화하지 않고 실패로 센다', async () => {
        const deps = makeDeps();
        vi.mocked(deps.issueOdds.store.write).mockResolvedValue(false);

        const result = await runIssueOdds(deps, NOW);

        expect(result).toMatchObject({ status: 'ok', updated: 0, failed: 1 });
        expect(deps.issueOdds.revalidate).not.toHaveBeenCalled();
    });

    it('한 이슈의 읽기가 던져도 다른 이슈는 계속 간다', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const other = { ...SHUTDOWN_ISSUE, slug: 'us-shutdown-second' };
        const deps = makeDeps({
            listActive: vi.fn(async () => [SHUTDOWN_ISSUE, other]),
        });
        vi.mocked(deps.issueOdds.store.read).mockImplementation(async slug => {
            if (slug === SHUTDOWN_ISSUE.slug) throw new Error('redis down');
            return null;
        });

        const result = await runIssueOdds(deps, NOW);

        expect(result).toEqual({
            status: 'ok',
            issues: 2,
            updated: 1,
            failed: 1,
        });
        expect(deps.issueOdds.revalidate).toHaveBeenCalledWith(
            'us-shutdown-second'
        );
    });

    it('활성 이슈를 못 읽으면 단계가 실패로 끝난다', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const deps = makeDeps({
            listActive: vi.fn(async () => {
                throw new Error('db down');
            }),
        });

        expect(await runIssueOdds(deps, NOW)).toEqual({
            status: 'failed',
            error: expect.stringContaining('db down'),
        });
    });
});
