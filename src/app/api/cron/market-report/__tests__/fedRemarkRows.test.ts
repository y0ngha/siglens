vi.mock('server-only', () => ({}));

const mocks = vi.hoisted(() => ({ fetchFedRemarks: vi.fn() }));

vi.mock('@/shared/api/fed/fedRemarksClient', () => ({
    fetchFedRemarks: mocks.fetchFedRemarks,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    KR_FIXED_SPEAKERS,
    US_FIXED_SPEAKERS,
} from '@/entities/market-article/lib/remarkSpeakers';
import type { FedRemark } from '@/shared/api/fed/fedRemarksClient';
import { buildSnapshotRemarks } from '../buildSnapshotRemarks';
import {
    FED_REMARK_SOURCE,
    FED_REMARK_SYMBOL,
    listFedRemarkRows,
    toFedRemarkRow,
} from '../fedRemarkRows';

const remark = (fields: Partial<FedRemark> = {}): FedRemark => ({
    kind: 'speech',
    surname: 'Bowman',
    title: 'Cross Currents in the U.S. Economy',
    venue: 'Speech At Yale CEO Summit, New York, New York',
    url: 'https://www.federalreserve.gov/newsevents/speech/bowman20261216a.htm',
    publishedAt: '2026-12-16T14:00:00.000Z',
    ...fields,
});

const WINDOW = {
    sinceMs: Date.parse('2026-12-16T05:00:00Z'),
    untilMs: Date.parse('2026-12-16T21:30:00Z'),
};

beforeEach(() => {
    mocks.fetchFedRemarks.mockReset();
});

describe('toFedRemarkRow', () => {
    it('연설은 연준 별칭·콜론·연설 낱말이 든 제목의 공식 출처 행이다', () => {
        expect(toFedRemarkRow(remark())).toEqual({
            id: 'fed-remark:https://www.federalreserve.gov/newsevents/speech/bowman20261216a.htm',
            publishedAt: '2026-12-16T14:00:00.000Z',
            titleEn:
                "Fed's Bowman: Cross Currents in the U.S. Economy (speech at Yale CEO Summit, New York, New York)",
            titleKo: null,
            sentiment: null,
            category: null,
            bodyKo: null,
            summaryKo: null,
            priceImpact: null,
            url: 'https://www.federalreserve.gov/newsevents/speech/bowman20261216a.htm',
            source: FED_REMARK_SOURCE,
            bodyEn: null,
            symbol: FED_REMARK_SYMBOL,
            tickers: [],
            analyzedAt: null,
        });
    });

    it('증언은 testifying과 자리의 전치사로 잇는다', () => {
        const row = toFedRemarkRow(
            remark({
                kind: 'testimony',
                title: 'Supervision and Regulation',
                venue: 'Testimony Before the Committee on Banking, U.S. Senate',
            })
        );

        expect(row.titleEn).toBe(
            "Fed's Bowman: Supervision and Regulation (testifying before the Committee on Banking, U.S. Senate)"
        );
    });

    it('자리 머리가 다르면 낱말 뒤에 그대로, 자리가 없으면 낱말만 붙인다', () => {
        const other = toFedRemarkRow(remark({ venue: 'Pre-recorded video' }));
        const empty = toFedRemarkRow(remark({ kind: 'testimony', venue: '' }));

        expect(other.titleEn).toBe(
            "Fed's Bowman: Cross Currents in the U.S. Economy (speech: Pre-recorded video)"
        );
        expect(empty.titleEn).toBe(
            "Fed's Bowman: Cross Currents in the U.S. Economy (testifying)"
        );
    });
});

describe('listFedRemarkRows', () => {
    it('RSS 두 피드의 발언을 행으로 바꾼다', async () => {
        mocks.fetchFedRemarks.mockResolvedValue([
            remark(),
            remark({ kind: 'testimony', surname: 'Warsh' }),
        ]);

        const rows = await listFedRemarkRows();

        expect(rows.map(row => row.titleEn.split(':')[0])).toEqual([
            "Fed's Bowman",
            "Fed's Warsh",
        ]);
    });
});

describe('공식 발언 행의 발언 요지 매칭', () => {
    it('흔한 성(보먼)도 일정에 연설이 있으면 공식 출처로 잡힌다', () => {
        const result = buildSnapshotRemarks({
            fixedSpeakers: US_FIXED_SPEAKERS,
            calendar: [{ event: 'Fed Bowman Speech' }],
            rows: [toFedRemarkRow(remark())],
            window: WINDOW,
            sources: [],
        });

        expect(result.remarks).toEqual([
            {
                speaker: '보먼',
                role: '연준 인사',
                event: '연준 보먼 연설',
                items: [
                    {
                        summary:
                            "Fed's Bowman: Cross Currents in the U.S. Economy (speech at Yale CEO Summit, New York, New York)",
                        outlet: 'Federal Reserve',
                        sourceId: 'news-1',
                        publishedAt: '2026-12-16T14:00:00.000Z',
                    },
                ],
            },
        ]);
        expect(result.sources[0]).toMatchObject({
            id: 'news-1',
            publisher: 'Federal Reserve',
            url: remark().url,
        });
    });

    it('의장 증언은 일정이 없어도 미국·한국 글의 고정 인물로 잡힌다', () => {
        const rows = [
            toFedRemarkRow(
                remark({
                    kind: 'testimony',
                    surname: 'Warsh',
                    title: 'Semiannual Monetary Policy Report to the Congress',
                    venue:
                        'Testimony Before the Committee on Financial Services',
                })
            ),
        ];
        const speakersOf = (fixed: typeof US_FIXED_SPEAKERS): string[] =>
            buildSnapshotRemarks({
                fixedSpeakers: fixed,
                calendar: [],
                rows,
                window: WINDOW,
                sources: [],
            }).remarks.map(item => item.speaker);

        expect(speakersOf(US_FIXED_SPEAKERS)).toEqual(['워시']);
        expect(speakersOf(KR_FIXED_SPEAKERS)).toEqual(['워시']);
    });

    it('일정에 없는 이사의 연설은 싣지 않는다', () => {
        const result = buildSnapshotRemarks({
            fixedSpeakers: US_FIXED_SPEAKERS,
            calendar: [],
            rows: [toFedRemarkRow(remark())],
            window: WINDOW,
            sources: [],
        });

        expect(result.remarks).toEqual([]);
    });
});
