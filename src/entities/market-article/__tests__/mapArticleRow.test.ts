import { describe, expect, it } from 'vitest';
import {
    toArticleListItem,
    toArticleRecord,
    toIndexEntry,
    toKrCloseArticleRecord,
    toKrPreopenArticleRecord,
    toPreopenArticleRecord,
    type MarketArticleDbRow,
} from '../lib/mapArticleRow';
import { MarketArticleRowError } from '../lib/parseArticleJson';
import {
    KR_FIXTURE_SOURCES,
    KR_LONG_NARRATIVE,
    KR_FIXTURE_FLOWS,
    KR_FIXTURE_FUTURES,
    buildKrCloseSnapshot,
    buildKrPreopenSnapshot,
} from './fixtures/krSnapshots';
import {
    FIXTURE_EXPECTATIONS,
    FIXTURE_NARRATIVE,
    FIXTURE_SOURCES,
    FIXTURE_V2_ASSETS,
    buildUsCloseSnapshot,
    buildUsCloseSnapshotV2,
    FIXTURE_ACTIVE_ISSUES,
    buildUsCloseSnapshotV3,
} from './fixtures/usCloseSnapshot';
import {
    FIXTURE_PREOPEN_NARRATIVE,
    buildUsPreopenSnapshot,
} from './fixtures/usPreopenSnapshot';

/**
 * DB가 돌려주는 모양(타임스탬프는 `Date`, jsonb는 JSON 왕복을 거친 값)의 행. jsonb는 실제로 저장·조회를 거친 것처럼
 * `JSON.parse(JSON.stringify(...))`를 통과시킨다.
 */
const roundTrip = (value: unknown): unknown =>
    JSON.parse(JSON.stringify(value));

function dbRow(
    overrides: Partial<MarketArticleDbRow> = {}
): MarketArticleDbRow {
    return {
        id: '7d9f3c52-3b8f-4a4e-8c0e-2f6a1b9d4e10',
        kind: 'close',
        market: 'us',
        slug: '2026-12-09',
        sessionDate: '2026-12-09',
        locale: 'ko',
        title: '12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승',
        summary: FIXTURE_NARRATIVE.summary,
        narrative: roundTrip(FIXTURE_NARRATIVE),
        data: roundTrip(buildUsCloseSnapshot()),
        sources: roundTrip(FIXTURE_SOURCES),
        status: 'published',
        verification: roundTrip({
            attempts: [{ check: { ok: true, problems: [] }, review: null }],
            seo: { indexable: true, reasons: [], similarity: 0.18 },
            alerted: false,
        }),
        model: 'deepseek-v4.1-pro',
        promptVersion: 'market-wrap-1',
        indexable: true,
        attempts: 1,
        publishedAt: new Date('2026-12-09T21:41:07.123Z'),
        createdAt: new Date('2026-12-09T21:40:00.000Z'),
        updatedAt: new Date('2026-12-09T21:41:07.500Z'),
        ...overrides,
    };
}

describe('toArticleRecord: 스냅샷 v1·v2', () => {
    it('v1 행은 그대로 읽고 같은 시각 대비 필드가 없다', () => {
        const record = toArticleRecord(dbRow());

        expect(record.data).toEqual(buildUsCloseSnapshot());
        expect(record.data.schemaVersion).toBe(1);
        expect(record.data.assets.some(row => 'vsPrevSameTimePct' in row)).toBe(
            false
        );
    });

    it('v3 행은 JSON 왕복을 거쳐도 시장 기대가 같다', () => {
        const v3 = buildUsCloseSnapshotV3();

        const record = toArticleRecord(dbRow({ data: roundTrip(v3) }));

        expect(record.data).toEqual(v3);
        expect(record.data.schemaVersion).toBe(3);
        expect(
            record.data.schemaVersion === 3 &&
                record.data.expectations?.rows.map(row => row.sourceKind)
        ).toEqual(['futures', 'prediction_market', 'prediction_market']);
    });

    it('v3에서 시장 기대를 못 모은 행(null, missing)도 읽는다', () => {
        const v3 = buildUsCloseSnapshotV3({
            expectations: null,
            missing: ['expectations'],
        });

        const record = toArticleRecord(dbRow({ data: roundTrip(v3) }));

        expect(record.data).toEqual(v3);
    });

    it('v3 행의 예상치·적중 기록은 JSON 왕복을 거쳐도 같다', () => {
        const base = buildUsCloseSnapshotV3();
        const expectations =
            base.schemaVersion === 3 ? base.expectations : null;
        const rows = (expectations?.rows ?? []).map((row, index) =>
            index === 2
                ? {
                      ...row,
                      estimate: '0.3%',
                      trackRecord: '지난 6번 중 4번 가장 높은 구간이 맞았어요',
                  }
                : row
        );
        const v3 = buildUsCloseSnapshotV3({
            expectations: { asOf: expectations?.asOf ?? 'x', rows },
        });

        const record = toArticleRecord(dbRow({ data: roundTrip(v3) }));

        expect(record.data).toEqual(v3);
    });

    it.each([
        ['estimate가 글자가 아니다', { estimate: 0.3 }],
        ['estimate가 빈 글자다', { estimate: '' }],
        ['trackRecord가 글자가 아니다', { trackRecord: 4 }],
    ])('v3 행의 %s이면 깨진 행으로 거른다', (_label, extra) => {
        const base = buildUsCloseSnapshotV3();
        const expectations =
            base.schemaVersion === 3 ? base.expectations : null;
        const rows = (expectations?.rows ?? []).map((row, index) =>
            index === 0 ? { ...row, ...extra } : row
        );
        const v3 = buildUsCloseSnapshotV3({
            expectations: { asOf: expectations?.asOf ?? 'x', rows } as never,
        });

        expect(() => toArticleRecord(dbRow({ data: roundTrip(v3) }))).toThrow();
    });

    it('v3 행의 활성 이슈는 JSON 왕복을 거쳐도 같고, 없는 행은 필드가 없는 채로 읽힌다', () => {
        const withIssues = buildUsCloseSnapshotV3({
            activeIssues: FIXTURE_ACTIVE_ISSUES,
        });

        const read = toArticleRecord(dbRow({ data: roundTrip(withIssues) }));
        const none = toArticleRecord(
            dbRow({ data: roundTrip(buildUsCloseSnapshotV3()) })
        );

        expect(read.data).toEqual(withIssues);
        expect('activeIssues' in none.data).toBe(false);
    });

    it.each([
        ['빈 배열', []],
        ['4건', [...FIXTURE_ACTIVE_ISSUES, FIXTURE_ACTIVE_ISSUES[0]]],
        ['배열이 아님', 'fomc'],
        ['슬러그 없음', [{ ...FIXTURE_ACTIVE_ISSUES[0], slug: undefined }]],
        ['빈 제목', [{ ...FIXTURE_ACTIVE_ISSUES[0], title: '' }]],
        ['빈 요약', [{ ...FIXTURE_ACTIVE_ISSUES[0], summary: '' }]],
        ['모르는 주제', [{ ...FIXTURE_ACTIVE_ISSUES[0], topic: 'sports' }]],
        [
            '첫 보도 시각이 문자열이 아님',
            [{ ...FIXTURE_ACTIVE_ISSUES[0], firstSeenAt: 1 }],
        ],
        ['null 항목', [null]],
    ])('v3 활성 이슈가 틀리면 던진다: %s', (_name, activeIssues) => {
        const data = { ...buildUsCloseSnapshotV3(), activeIssues };

        expect(() => toArticleRecord(dbRow({ data }))).toThrow(
            MarketArticleRowError
        );
    });

    it('v2 행은 JSON 왕복(저장·조회)을 거쳐도 값이 같다', () => {
        const v2 = buildUsCloseSnapshotV2();

        const record = toArticleRecord(dbRow({ data: roundTrip(v2) }));

        expect(record.data).toEqual(v2);
        expect(record.data.schemaVersion).toBe(2);
        expect(record.data.assets.map(row => row.symbol)).toEqual([
            'GCUSD',
            '^NDX',
            'CL=F',
            'NG=F',
            'DX-Y.NYB',
            'KRW=X',
            'BTCUSD',
        ]);
    });

    it('v2에서 같은 시각 대비 값이 없는 행은 필드가 없는 채로 읽힌다', () => {
        const record = toArticleRecord(
            dbRow({ data: roundTrip(buildUsCloseSnapshotV2()) })
        );

        const dollar = record.data.assets.find(
            row => row.symbol === 'DX-Y.NYB'
        );
        expect(dollar !== undefined && 'vsPrevSameTimePct' in dollar).toBe(
            false
        );
    });

    it('v2 행도 목록 변환(toArticleListItem)에서 슬러그를 그대로 읽는다', () => {
        expect(
            toArticleListItem(
                dbRow({ data: roundTrip(buildUsCloseSnapshotV2()) })
            ).slug
        ).toBe('2026-12-09');
    });
});

describe('toArticleRecord', () => {
    it('타임스탬프는 ISO 문자열로, jsonb는 모델 타입으로 돌려준다', () => {
        const record = toArticleRecord(dbRow());
        expect(record.publishedAt).toBe('2026-12-09T21:41:07.123Z');
        expect(record.createdAt).toBe('2026-12-09T21:40:00.000Z');
        expect(record.updatedAt).toBe('2026-12-09T21:41:07.500Z');
        expect(record.narrative).toEqual(FIXTURE_NARRATIVE);
        expect(record.sources).toEqual(FIXTURE_SOURCES);
        expect(record.data).toEqual(buildUsCloseSnapshot());
        expect(record.verification.seo?.similarity).toBe(0.18);
        expect(record.verification.alerted).toBe(false);
    });

    it('데이터 캐시처럼 JSON을 왕복해도 같다(Date가 남지 않는다)', () => {
        const record = toArticleRecord(dbRow());
        expect(JSON.parse(JSON.stringify(record))).toEqual(record);
    });

    it('서술이 없는 행(data_only)은 narrative·summary·publishedAt이 null이다', () => {
        const record = toArticleRecord(
            dbRow({
                status: 'data_only',
                narrative: null,
                summary: null,
                model: null,
                promptVersion: null,
                indexable: false,
                publishedAt: null,
            })
        );
        expect(record.narrative).toBeNull();
        expect(record.summary).toBeNull();
        expect(record.publishedAt).toBeNull();
        expect(record.indexable).toBe(false);
    });

    it('빈 verification({})은 시도 없음으로 읽는다', () => {
        expect(
            toArticleRecord(dbRow({ verification: {} })).verification
        ).toEqual({ attempts: [] });
    });

    it('프롬프트 버전은 쓰기·검토 두 문자열일 때만 싣는다', () => {
        const valid = toArticleRecord(
            dbRow({
                verification: {
                    attempts: [],
                    promptVersions: { write: 'w', review: 'r' },
                },
            })
        ).verification;
        const broken = toArticleRecord(
            dbRow({
                verification: {
                    attempts: [],
                    promptVersions: { write: 'w' },
                },
            })
        ).verification;

        expect({
            valid: valid.promptVersions,
            broken: broken.promptVersions,
        }).toEqual({ valid: { write: 'w', review: 'r' }, broken: undefined });
    });

    it('문장을 빼고 낸 기록(trimmed)은 모양이 맞을 때만 싣는다', () => {
        const trimmedOf = (trimmed: unknown) =>
            toArticleRecord(dbRow({ verification: { attempts: [], trimmed } }))
                .verification.trimmed;

        expect(trimmedOf({ attempt: 3, removed: ['문장.'] })).toEqual({
            attempt: 3,
            removed: ['문장.'],
        });
        expect(trimmedOf({ attempt: '3', removed: [] })).toBeUndefined();
        expect(trimmedOf({ attempt: 3, removed: [1] })).toBeUndefined();
        expect(trimmedOf([])).toBeUndefined();
    });

    it('모양이 틀린 verification의 seo·alerted는 싣지 않는다', () => {
        const record = toArticleRecord(
            dbRow({
                verification: {
                    attempts: [],
                    seo: { indexable: 'yes' },
                    alerted: 1,
                },
            })
        );
        expect(record.verification).toEqual({ attempts: [] });
    });

    it('모양이 틀린 시도 항목은 버리고 맞는 항목만 싣는다', () => {
        const good = { check: { ok: true, problems: [] }, review: null };
        const record = toArticleRecord(
            dbRow({
                verification: {
                    attempts: [
                        good,
                        'x',
                        null,
                        [],
                        { check: 1, review: null },
                        { check: null, review: 'no' },
                        { check: null },
                    ],
                },
            })
        );
        expect(record.verification.attempts).toEqual([good]);
    });

    describe('깨진 jsonb는 던진다(빈 글로 읽지 않는다)', () => {
        const cases: [string, Partial<MarketArticleDbRow>][] = [
            ['data', { data: { schemaVersion: 4 } }],
            ['data', { data: { schemaVersion: 3 } }],
            ['data', { data: { schemaVersion: 2 } }],
            [
                'data',
                {
                    data: roundTrip(
                        buildUsCloseSnapshotV2({
                            assets: [
                                {
                                    ...FIXTURE_V2_ASSETS[0],
                                    vsPrevSameTimePct: '0.5' as never,
                                },
                            ],
                        })
                    ),
                },
            ],
            [
                'data',
                {
                    data: roundTrip(
                        buildUsCloseSnapshotV3({
                            expectations: { asOf: 'x', rows: [{}] } as never,
                        })
                    ),
                },
            ],
            [
                'data',
                {
                    data: roundTrip(
                        buildUsCloseSnapshotV3({
                            expectations: {
                                asOf: 'x',
                                rows: [
                                    {
                                        ...FIXTURE_EXPECTATIONS.rows[0],
                                        sourceKind: 'cftc',
                                    },
                                ],
                            } as never,
                        })
                    ),
                },
            ],
            [
                'data',
                {
                    data: roundTrip(
                        buildUsCloseSnapshotV3({
                            expectations: {
                                asOf: 'x',
                                rows: [
                                    {
                                        ...FIXTURE_EXPECTATIONS.rows[0],
                                        outcomes: [
                                            {
                                                label: { kind: 'fed' },
                                                pct: '80',
                                            },
                                        ],
                                    },
                                ],
                            } as never,
                        })
                    ),
                },
            ],
            [
                'data',
                {
                    data: roundTrip(
                        buildUsCloseSnapshotV3({
                            expectations: {
                                asOf: 'x',
                                rows: [
                                    {
                                        ...FIXTURE_EXPECTATIONS.rows[0],
                                        meaning: { kind: 'fomc' },
                                    },
                                ],
                            } as never,
                        })
                    ),
                },
            ],
            [
                'data',
                {
                    data: roundTrip(
                        buildUsCloseSnapshotV3({
                            expectations: {
                                asOf: 'x',
                                rows: [
                                    {
                                        ...FIXTURE_EXPECTATIONS.rows[0],
                                        meaning: {
                                            kind: 'macro',
                                            series: 'cpi',
                                        },
                                    },
                                ],
                            } as never,
                        })
                    ),
                },
            ],
            [
                'data',
                {
                    data: roundTrip(
                        buildUsCloseSnapshotV3({
                            expectations: {
                                asOf: 'x',
                                rows: [
                                    {
                                        ...FIXTURE_EXPECTATIONS.rows[0],
                                        meaning: {
                                            kind: 'macro',
                                            series: 'bogus',
                                            period: '2026-11',
                                        },
                                    },
                                ],
                            } as never,
                        })
                    ),
                },
            ],
            [
                'data',
                {
                    data: roundTrip(
                        buildUsCloseSnapshotV3({
                            expectations: {
                                asOf: 'x',
                                rows: [
                                    {
                                        ...FIXTURE_EXPECTATIONS.rows[0],
                                        meaning: {
                                            kind: 'gdp',
                                            date: '2026-12-01',
                                        },
                                    },
                                ],
                            } as never,
                        })
                    ),
                },
            ],
            [
                'data',
                {
                    data: roundTrip(
                        buildUsCloseSnapshotV3({
                            expectations: {
                                asOf: 'x',
                                rows: [
                                    {
                                        ...FIXTURE_EXPECTATIONS.rows[0],
                                        outcomes: [
                                            {
                                                label: {
                                                    kind: 'fed',
                                                    steps: 1,
                                                    over: 'no',
                                                },
                                                pct: 5,
                                            },
                                        ],
                                    },
                                ],
                            } as never,
                        })
                    ),
                },
            ],
            [
                'data',
                {
                    data: roundTrip(
                        buildUsCloseSnapshotV3({
                            expectations: {
                                asOf: 'x',
                                rows: [
                                    {
                                        ...FIXTURE_EXPECTATIONS.rows[0],
                                        outcomes: [
                                            {
                                                label: {
                                                    kind: 'fed',
                                                    steps: '1',
                                                    over: false,
                                                },
                                                pct: 5,
                                            },
                                        ],
                                    },
                                ],
                            } as never,
                        })
                    ),
                },
            ],
            [
                'data',
                {
                    data: roundTrip(
                        buildUsCloseSnapshotV3({
                            expectations: {
                                asOf: 'x',
                                rows: [
                                    {
                                        ...FIXTURE_EXPECTATIONS.rows[0],
                                        outcomes: [
                                            {
                                                label: {
                                                    kind: 'target',
                                                    lower: 3.5,
                                                },
                                                pct: 5,
                                            },
                                        ],
                                    },
                                ],
                            } as never,
                        })
                    ),
                },
            ],
            [
                'data',
                {
                    data: roundTrip(
                        buildUsCloseSnapshotV3({
                            expectations: {
                                asOf: 'x',
                                rows: [
                                    {
                                        ...FIXTURE_EXPECTATIONS.rows[0],
                                        outcomes: [
                                            {
                                                label: {
                                                    kind: 'bounds',
                                                    lower: 1,
                                                    upper: null,
                                                },
                                                pct: 5,
                                            },
                                        ],
                                    },
                                ],
                            } as never,
                        })
                    ),
                },
            ],
            [
                'data',
                {
                    data: roundTrip(
                        buildUsCloseSnapshotV3({
                            expectations: {
                                asOf: 'x',
                                rows: [
                                    {
                                        ...FIXTURE_EXPECTATIONS.rows[0],
                                        outcomes: [
                                            {
                                                label: { kind: 'raw', text: 1 },
                                                pct: 5,
                                            },
                                        ],
                                    },
                                ],
                            } as never,
                        })
                    ),
                },
            ],
            [
                'data',
                {
                    data: roundTrip(
                        buildUsCloseSnapshotV3({
                            expectations: {
                                asOf: 'x',
                                rows: [
                                    {
                                        ...FIXTURE_EXPECTATIONS.rows[0],
                                        outcomes: [
                                            {
                                                label: { kind: 'mystery' },
                                                pct: 5,
                                            },
                                        ],
                                    },
                                ],
                            } as never,
                        })
                    ),
                },
            ],
            [
                'data',
                {
                    data: {
                        ...(roundTrip(buildUsCloseSnapshotV2()) as object),
                        indices: [null],
                    },
                },
            ],
            ['data', { data: null }],
            ['narrative', { narrative: { summary: 1, paragraphs: [] } }],
            [
                'narrative',
                {
                    narrative: {
                        summary: '요약',
                        paragraphs: [
                            { topic: 'nope', body: '본문', sourceIds: [] },
                        ],
                    },
                },
            ],
            ['sources', { sources: [{ id: 'x' }] }],
            ['sources', { sources: {} }],
            ['verification', { verification: [] }],
            ['verification', { verification: { attempts: 'x' } }],
        ];

        it.each(cases)('%s 열: %j', (column, override) => {
            expect(() => toArticleRecord(dbRow(override))).toThrow(
                MarketArticleRowError
            );
            expect(() => toArticleRecord(dbRow(override))).toThrow(
                `column=${column}`
            );
        });

        it('오류 메시지에 slug가 있어 어느 행인지 알 수 있다', () => {
            expect(() =>
                toArticleRecord(dbRow({ data: null, slug: '2026-12-08' }))
            ).toThrow('slug=2026-12-08');
        });
    });
});

describe('toArticleListItem', () => {
    it('표 스냅샷·출처·검증 기록 없이 목록에 필요한 열만 돌려준다', () => {
        const {
            data: _data,
            sources: _sources,
            verification: _verification,
            createdAt: _createdAt,
            ...listColumns
        } = dbRow();
        const item = toArticleListItem(listColumns);
        expect(Object.keys(item).toSorted()).toEqual(
            [
                'id',
                'kind',
                'market',
                'slug',
                'sessionDate',
                'locale',
                'title',
                'summary',
                'narrative',
                'status',
                'model',
                'promptVersion',
                'indexable',
                'attempts',
                'publishedAt',
                'updatedAt',
            ].toSorted()
        );
        expect(item.narrative).toEqual(FIXTURE_NARRATIVE);
        expect(item.publishedAt).toBe('2026-12-09T21:41:07.123Z');
    });
});

describe('toIndexEntry', () => {
    it('사이트맵 한 줄에 필요한 값만 ISO 문자열로 돌려준다', () => {
        expect(toIndexEntry(dbRow())).toEqual({
            kind: 'close',
            market: 'us',
            slug: '2026-12-09',
            sessionDate: '2026-12-09',
            publishedAt: '2026-12-09T21:41:07.123Z',
            updatedAt: '2026-12-09T21:41:07.500Z',
        });
    });

    it('한국 글 행은 시장을 kr로 돌려준다(주소가 시장으로 갈린다)', () => {
        expect(toIndexEntry(dbRow({ market: 'kr' })).market).toBe('kr');
    });

    it('시장 열을 읽지 않은 행에는 market 필드를 두지 않는다', () => {
        const { market: _market, ...withoutMarket } = dbRow();

        expect('market' in toIndexEntry(withoutMarket)).toBe(false);
    });

    it('발행 시각이 없으면 null이다', () => {
        expect(
            toIndexEntry(dbRow({ publishedAt: null })).publishedAt
        ).toBeNull();
    });
});

describe('toPreopenArticleRecord: 장 시작 전 스냅샷', () => {
    const preopenRow = (data: unknown = buildUsPreopenSnapshot()) =>
        dbRow({
            kind: 'preopen',
            slug: '2026-12-10',
            sessionDate: '2026-12-10',
            narrative: roundTrip(FIXTURE_PREOPEN_NARRATIVE),
            data: roundTrip(data),
        });

    it('jsonb 왕복을 거친 스냅샷을 그대로 읽고 서술의 장 시작 전 주제도 받는다', () => {
        const record = toPreopenArticleRecord(preopenRow());

        expect(record.kind).toBe('preopen');
        expect(record.data).toEqual(buildUsPreopenSnapshot());
        expect(record.narrative?.paragraphs.map(p => p.topic)).toEqual([
            'overnight_futures',
            'today_schedule',
        ]);
    });

    it('전 거래일 글과 시장 기대가 없는(null) 스냅샷도 읽는다', () => {
        const record = toPreopenArticleRecord(
            preopenRow(
                buildUsPreopenSnapshot({
                    previousClose: null,
                    expectations: null,
                })
            )
        );

        expect(record.data.previousClose).toBeNull();
        expect(record.data.expectations).toBeNull();
    });

    it.each([
        ['마감 글 스냅샷', () => buildUsCloseSnapshot()],
        [
            '선물이 배열이 아니다',
            () => ({ ...buildUsPreopenSnapshot(), futures: 1 }),
        ],
        [
            '오늘 일정이 없다',
            () => ({ ...buildUsPreopenSnapshot(), today: null }),
        ],
        [
            '전 거래일 글의 경로가 문자열이 아니다',
            () => ({
                ...buildUsPreopenSnapshot(),
                previousClose: {
                    sessionDate: '2026-12-09',
                    title: 't',
                    path: 1,
                },
            }),
        ],
        [
            '시장 기대 줄이 깨졌다',
            () => ({
                ...buildUsPreopenSnapshot(),
                expectations: { asOf: 'x', rows: [{ sourceKind: 'oracle' }] },
            }),
        ],
        [
            '선물의 같은 시각 대비가 NaN이다',
            () => ({
                ...buildUsPreopenSnapshot(),
                futures: [{ symbol: 'ES=F', vsPrevSameTimePct: 'x' }],
            }),
        ],
    ])('모양이 틀린 data(%s)는 던진다', (_label, make) => {
        expect(() => toPreopenArticleRecord(preopenRow(make()))).toThrow(
            MarketArticleRowError
        );
    });

    it('프리마켓 특징 종목은 JSON 왕복을 거쳐도 같고, 없는 스냅샷은 필드가 없는 채로 읽힌다', () => {
        const withMovers = buildUsPreopenSnapshot({
            premarketMovers: [
                {
                    symbol: 'NVDA',
                    nameKo: '엔비디아',
                    price: 140.12,
                    changePct: -3.4,
                    asOf: '2026-12-10T13:15:00.000Z',
                },
            ],
        });

        const read = toPreopenArticleRecord(preopenRow(withMovers));
        const none = toPreopenArticleRecord(preopenRow());

        expect(read.data).toEqual(withMovers);
        expect('premarketMovers' in none.data).toBe(false);
    });

    it.each([
        ['빈 배열', []],
        ['배열이 아님', 'NVDA'],
        [
            '가격이 숫자가 아님',
            [{ symbol: 'A', nameKo: 'a', price: 'x', changePct: 1 }],
        ],
        [
            '등락률이 NaN',
            [{ symbol: 'A', nameKo: 'a', price: 1, changePct: Number.NaN }],
        ],
        ['이름 없음', [{ symbol: 'A', price: 1, changePct: 1 }]],
    ])('프리마켓 특징 종목이 깨졌으면(%s) 던진다', (_label, movers) => {
        expect(() =>
            toPreopenArticleRecord(
                preopenRow({
                    ...buildUsPreopenSnapshot(),
                    premarketMovers: movers,
                })
            )
        ).toThrow(MarketArticleRowError);
    });

    it('활성 이슈는 JSON 왕복을 거쳐도 같고, 없는 스냅샷은 필드가 없는 채로 읽힌다', () => {
        const withIssues = buildUsPreopenSnapshot({
            activeIssues: FIXTURE_ACTIVE_ISSUES,
        });

        const read = toPreopenArticleRecord(preopenRow(withIssues));
        const none = toPreopenArticleRecord(preopenRow());

        expect(read.data).toEqual(withIssues);
        expect('activeIssues' in none.data).toBe(false);
    });

    it.each([
        ['빈 배열', []],
        ['4건', [...FIXTURE_ACTIVE_ISSUES, FIXTURE_ACTIVE_ISSUES[0]]],
        ['배열이 아님', 'fomc'],
        ['슬러그 없음', [{ ...FIXTURE_ACTIVE_ISSUES[0], slug: undefined }]],
        ['빈 제목', [{ ...FIXTURE_ACTIVE_ISSUES[0], title: '' }]],
        ['빈 요약', [{ ...FIXTURE_ACTIVE_ISSUES[0], summary: '' }]],
        ['모르는 주제', [{ ...FIXTURE_ACTIVE_ISSUES[0], topic: 'sports' }]],
        [
            '첫 보도 시각이 문자열이 아님',
            [{ ...FIXTURE_ACTIVE_ISSUES[0], firstSeenAt: 1 }],
        ],
        ['null 항목', [null]],
    ])('활성 이슈가 틀리면 던진다: %s', (_name, activeIssues) => {
        const data = { ...buildUsPreopenSnapshot(), activeIssues };

        expect(() => toPreopenArticleRecord(preopenRow(data))).toThrow(
            MarketArticleRowError
        );
    });

    it('장 마감 글 읽기(toArticleRecord)는 장 시작 전 스냅샷을 받지 않는다', () => {
        expect(() => toArticleRecord(preopenRow())).toThrow(
            MarketArticleRowError
        );
    });
});

describe('toKrCloseArticleRecord: 한국 마감 스냅샷', () => {
    const krRow = (data: unknown = buildKrCloseSnapshot()) =>
        dbRow({
            market: 'kr',
            slug: '2026-12-11',
            sessionDate: '2026-12-11',
            narrative: roundTrip(KR_LONG_NARRATIVE),
            sources: roundTrip(KR_FIXTURE_SOURCES),
            data: roundTrip(data),
        });

    it('jsonb 왕복을 거친 한국 스냅샷을 그대로 읽는다', () => {
        const record = toKrCloseArticleRecord(krRow());

        expect({
            market: record.market,
            data: record.data,
            narrative: record.narrative,
        }).toEqual({
            market: 'kr',
            data: buildKrCloseSnapshot(),
            narrative: KR_LONG_NARRATIVE,
        });
    });

    it('간밤 미국 장이 없는(null) 스냅샷도 읽는다', () => {
        const record = toKrCloseArticleRecord(
            krRow(buildKrCloseSnapshot({ usOvernight: null }))
        );

        expect(record.data.usOvernight).toBeNull();
    });

    it('순매수와 선물을 실은 스냅샷도 jsonb 왕복 뒤 그대로 읽는다', () => {
        const data = buildKrCloseSnapshot({
            investorFlows: KR_FIXTURE_FLOWS,
            futures: KR_FIXTURE_FUTURES,
        });

        expect(toKrCloseArticleRecord(krRow(data)).data).toEqual(data);
    });

    it.each([
        [
            '순매수 행의 시장이 코스피·코스닥이 아니다',
            () => ({
                ...buildKrCloseSnapshot(),
                investorFlows: [{ ...KR_FIXTURE_FLOWS[0], market: 'nyse' }],
            }),
        ],
        [
            '순매수 행의 금액이 숫자가 아니다',
            () => ({
                ...buildKrCloseSnapshot(),
                investorFlows: [{ ...KR_FIXTURE_FLOWS[0], foreignNet: '1' }],
            }),
        ],
        [
            '순매수가 배열이 아니다',
            () => ({ ...buildKrCloseSnapshot(), investorFlows: {} }),
        ],
        [
            '선물 행의 가격이 숫자가 아니다',
            () => ({
                ...buildKrCloseSnapshot(),
                futures: [{ ...KR_FIXTURE_FUTURES[0], price: 'x' }],
            }),
        ],
    ])('선택 필드가 있으면 모양을 본다: %s', (_label, data) => {
        expect(() => toKrCloseArticleRecord(krRow(data()))).toThrow(
            MarketArticleRowError
        );
    });

    it.each([
        ['미국 마감 글 스냅샷', () => buildUsCloseSnapshot()],
        ['한국 개장 전 스냅샷', () => buildKrPreopenSnapshot()],
        [
            '스키마 버전이 다르다',
            () => ({ ...buildKrCloseSnapshot(), schemaVersion: 2 }),
        ],
        [
            '지수가 배열이 아니다',
            () => ({ ...buildKrCloseSnapshot(), indices: 1 }),
        ],
        [
            '지수 행의 가격이 숫자가 아니다',
            () => ({
                ...buildKrCloseSnapshot(),
                indices: [
                    {
                        symbol: 'KS11',
                        nameKo: '코스피',
                        price: 'x',
                        changePct: 1,
                        asOf: null,
                    },
                ],
            }),
        ],
        [
            '환율 행에 이름이 없다',
            () => ({
                ...buildKrCloseSnapshot(),
                fx: [{ symbol: 'USDKRW', price: 1, changePct: 1, asOf: null }],
            }),
        ],
        [
            '간밤 미국 장의 경로가 문자열이 아니다',
            () => ({
                ...buildKrCloseSnapshot(),
                usOvernight: {
                    sessionDate: 'd',
                    title: 't',
                    path: 1,
                    rows: [],
                },
            }),
        ],
        [
            '다음 거래일 일정에 날짜가 없다',
            () => ({
                ...buildKrCloseSnapshot(),
                nextSession: { economic: [] },
            }),
        ],
        [
            '발표된 지표의 실제값이 숫자가 아니다',
            () => ({
                ...buildKrCloseSnapshot(),
                releasedToday: [
                    {
                        date: 'd',
                        event: 'e',
                        nameKo: 'n',
                        impact: 'High',
                        actual: 'x',
                        estimate: null,
                        previous: null,
                    },
                ],
            }),
        ],
        [
            '못 모음 이름이 문자열 배열이 아니다',
            () => ({ ...buildKrCloseSnapshot(), missing: [1] }),
        ],
    ])('모양이 틀린 행(%s)은 던진다', (_label, data) => {
        expect(() => toKrCloseArticleRecord(krRow(data()))).toThrow(
            MarketArticleRowError
        );
    });
});

describe('toKrPreopenArticleRecord: 한국 개장 전 스냅샷', () => {
    const krPreopenRow = (data: unknown = buildKrPreopenSnapshot()) =>
        dbRow({
            kind: 'preopen',
            market: 'kr',
            slug: '2026-12-11',
            sessionDate: '2026-12-11',
            narrative: roundTrip(KR_LONG_NARRATIVE),
            data: roundTrip(data),
        });

    it('jsonb 왕복을 거친 한국 개장 전 스냅샷을 그대로 읽는다', () => {
        const record = toKrPreopenArticleRecord(krPreopenRow());

        expect({ kind: record.kind, data: record.data }).toEqual({
            kind: 'preopen',
            data: buildKrPreopenSnapshot(),
        });
    });

    it('전 거래일 마감 글과 간밤 미국 장이 없는 스냅샷도 읽는다', () => {
        const record = toKrPreopenArticleRecord(
            krPreopenRow(
                buildKrPreopenSnapshot({
                    previousClose: null,
                    usOvernight: null,
                })
            )
        );

        expect([record.data.previousClose, record.data.usOvernight]).toEqual([
            null,
            null,
        ]);
    });

    it.each([
        ['한국 마감 스냅샷', () => buildKrCloseSnapshot()],
        ['미국 개장 전 스냅샷', () => buildUsPreopenSnapshot()],
        [
            '환율이 배열이 아니다',
            () => ({ ...buildKrPreopenSnapshot(), fx: 1 }),
        ],
        [
            '오늘 일정이 없다',
            () => ({ ...buildKrPreopenSnapshot(), today: null }),
        ],
        [
            '전 거래일 글의 경로가 문자열이 아니다',
            () => ({
                ...buildKrPreopenSnapshot(),
                previousClose: { sessionDate: 'd', title: 't', path: 1 },
            }),
        ],
        [
            '기사가 배열이 아니다',
            () => ({ ...buildKrPreopenSnapshot(), news: 'x' }),
        ],
    ])('모양이 틀린 행(%s)은 던진다', (_label, data) => {
        expect(() => toKrPreopenArticleRecord(krPreopenRow(data()))).toThrow(
            MarketArticleRowError
        );
    });
});
