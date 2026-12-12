import { describe, expect, it } from 'vitest';
import { remarkNewsRow } from '@/entities/market-article/__tests__/fixtures/remarkNews';
import {
    KR_FIXED_SPEAKERS,
    US_FIXED_SPEAKERS,
} from '@/entities/market-article/lib/remarkSpeakers';
import { buildSnapshotRemarks } from '../buildSnapshotRemarks';

const WINDOW = {
    sinceMs: Date.parse('2026-12-09T05:00:00Z'),
    untilMs: Date.parse('2026-12-10T01:00:00Z'),
};

describe('buildSnapshotRemarks', () => {
    it('일정 인물은 일정 이름(한국어)이 붙고, 고정 인물은 event가 null이다', () => {
        const rows = [
            remarkNewsRow(1, {
                titleEn: 'Fed Goolsbee says labor market is cooling',
                summaryKo: '굴스비 총재는 고용이 식는다고 말했어요.',
                publishedAt: '2026-12-09T16:00:00Z',
            }),
            remarkNewsRow(2, {
                titleEn: 'Trump says tariffs on Mexico will stay',
                summaryKo: '트럼프 대통령이 관세 유지를 말했어요.',
                publishedAt: '2026-12-09T17:00:00Z',
            }),
        ];

        const result = buildSnapshotRemarks({
            fixedSpeakers: US_FIXED_SPEAKERS,
            calendar: [{ event: 'Fed Goolsbee Speech' }],
            rows,
            window: WINDOW,
            sources: [],
        });

        expect(
            result.remarks.map(({ speaker, event, items }) => ({
                speaker,
                event,
                ids: items.map(item => item.sourceId),
            }))
        ).toEqual([
            { speaker: '굴스비', event: '연준 굴스비 연설', ids: ['news-1'] },
            { speaker: '트럼프', event: null, ids: ['news-2'] },
        ]);
        expect(result.sources.map(item => item.id)).toEqual([
            'news-1',
            'news-2',
        ]);
    });

    it('매칭 기사가 없으면 빈 배열이고 기사 목록은 그대로다', () => {
        const result = buildSnapshotRemarks({
            fixedSpeakers: KR_FIXED_SPEAKERS,
            calendar: [],
            rows: [remarkNewsRow(1)],
            window: WINDOW,
            sources: [],
        });

        expect(result).toEqual({ sources: [], remarks: [] });
    });

    it('한국 글은 한은 총재와 연준 의장단을 이름으로 찾는다', () => {
        const rows = [
            remarkNewsRow(1, {
                titleEn: 'x',
                titleKo: '한은 총재 "환율 변동성 주시"',
                summaryKo: '총재는 시장 안정에 집중한다고 밝혔어요.',
                source: '연합뉴스',
                publishedAt: '2026-12-09T03:00:00Z',
            }),
            remarkNewsRow(2, {
                titleEn: 'Fed Chair Powell says rates are well positioned',
                summaryKo: '파월 의장은 금리가 적절하다고 말했어요.',
                publishedAt: '2026-12-09T20:00:00Z',
            }),
        ];

        const result = buildSnapshotRemarks({
            fixedSpeakers: KR_FIXED_SPEAKERS,
            calendar: [],
            rows,
            window: { ...WINDOW, sinceMs: Date.parse('2026-12-08T15:00:00Z') },
            sources: [],
        });

        expect(result.remarks.map(remark => remark.speaker)).toEqual([
            '한국은행 총재',
            '파월',
        ]);
    });

    it('FOMC 기자회견 일정이 성 없이 열려도, 일정이 없는 날에도 현직 연준 의장의 발언을 찾는다', () => {
        const rows = [
            remarkNewsRow(1, {
                titleEn: 'Fed Chair Warsh says rates are on hold',
                summaryKo: '워시 의장은 금리를 동결한다고 말했어요.',
                publishedAt: '2026-12-09T19:00:00Z',
            }),
        ];
        const find = (calendar: { event: string }[]) =>
            buildSnapshotRemarks({
                fixedSpeakers: US_FIXED_SPEAKERS,
                calendar,
                rows,
                window: WINDOW,
                sources: [],
            }).remarks.map(({ speaker, role, event }) => ({
                speaker,
                role,
                event,
            }));

        expect(find([{ event: 'FOMC Press Conference' }])).toEqual([
            { speaker: '워시', role: '연준 의장', event: '연준 의장 기자회견' },
        ]);
        expect(find([])).toEqual([
            { speaker: '워시', role: '연준 의장', event: null },
        ]);
    });

    it('요약이 아직 없는 발언 기사는 제목으로 싣는다', () => {
        const result = buildSnapshotRemarks({
            fixedSpeakers: US_FIXED_SPEAKERS,
            calendar: [],
            rows: [
                remarkNewsRow(1, {
                    titleEn: 'Trump says the Fed is killing the market',
                    titleKo: '트럼프 "연준이 시장을 죽이고 있다"',
                    summaryKo: null,
                    publishedAt: '2026-12-09T16:00:00Z',
                }),
            ],
            window: WINDOW,
            sources: [],
        });

        expect(result.remarks[0].items.map(item => item.summary)).toEqual([
            '트럼프 "연준이 시장을 죽이고 있다"',
        ]);
    });
});
