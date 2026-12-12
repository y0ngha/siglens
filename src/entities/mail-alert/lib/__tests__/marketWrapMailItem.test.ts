import {
    FIXTURE_ACTIVE_ISSUES,
    buildUsCloseSnapshot,
    buildUsCloseSnapshotV2,
    buildUsCloseSnapshotV3,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import {
    dataOnlyArticle,
    nextSessionCalendarRow,
    publishedArticle,
    snapshotWithSchedule,
} from '../../__tests__/fixtures/marketWrapArticle';
import {
    MAIL_ALERT_MARKET_WRAP_MAX_ISSUES,
    MAIL_ALERT_MARKET_WRAP_MAX_SCHEDULE,
} from '../mailAlertConstants';
import { buildMarketWrapMailItem } from '../marketWrapMailItem';

describe('buildMarketWrapMailItem', () => {
    it('발행된 글: 제목, 요약, 세션 날짜, 글 경로를 그대로 옮긴다', () => {
        const item = buildMarketWrapMailItem(publishedArticle());

        expect(item).toMatchObject({
            kind: 'market_wrap',
            market: 'us',
            sessionDate: '2026-12-09',
            title: '12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승',
            url: '/market/daily/us/2026-12-09',
        });
        expect(item.summary).toContain('9일 미국 증시는 대형주가 보합권');
    });

    it('표는 S&P, 나스닥, 다우, 러셀, VIX, 10년물, 금 순서이고 값은 스냅샷 그대로다', () => {
        const { rows } = buildMarketWrapMailItem(publishedArticle());

        expect(rows.map(row => row.key)).toEqual([
            'spx',
            'nasdaq',
            'dow',
            'russell',
            'vix',
            'us10y',
            'gold',
        ]);
        expect(rows.find(row => row.key === 'nasdaq')).toEqual({
            key: 'nasdaq',
            value: 19902.8099999999999,
            changePct: 0.159999,
        });
        // 10년물은 금리(%)라 등락률이 없다.
        expect(rows.find(row => row.key === 'us10y')).toEqual({
            key: 'us10y',
            value: 4.38,
            changePct: null,
        });
        expect(rows.find(row => row.key === 'gold')).toEqual({
            key: 'gold',
            value: 4021.3,
            changePct: 0.62,
        });
    });

    it('스냅샷에 없는 값은 줄을 만들지 않는다(국채·금·러셀이 없는 글)', () => {
        const base = buildUsCloseSnapshot();
        const item = buildMarketWrapMailItem(
            publishedArticle(
                {},
                {
                    ...base,
                    indices: base.indices.filter(row => row.symbol !== 'RUT'),
                    assets: [],
                    treasury: null,
                    missing: ['treasury', 'assets'],
                }
            )
        );

        expect(item.rows.map(row => row.key)).toEqual([
            'spx',
            'nasdaq',
            'dow',
            'vix',
        ]);
    });

    it('10년물 값이 비어 있으면 그 줄만 뺀다', () => {
        const base = buildUsCloseSnapshot();
        const item = buildMarketWrapMailItem(
            publishedArticle(
                {},
                {
                    ...base,
                    treasury: {
                        asOf: '2026-12-09',
                        year2: 4.12,
                        year10: null,
                        prevYear2: 4.15,
                        prevYear10: null,
                        source: 'treasury.gov',
                    },
                }
            )
        );

        expect(item.rows.map(row => row.key)).not.toContain('us10y');
    });

    it('표만 있는 글(data_only)은 요약이 null이고 표는 그대로다', () => {
        const item = buildMarketWrapMailItem(dataOnlyArticle());

        expect(item.summary).toBeNull();
        expect(item.rows).toHaveLength(7);
    });

    it('요약의 줄바꿈은 \\n으로 통일하고 앞뒤 공백을 자른다', () => {
        const base = publishedArticle();
        const item = buildMarketWrapMailItem({
            ...base,
            summary: '  첫 문장이에요.\r\n둘째 문장이에요.\n셋째 문장이에요.  ',
            narrative:
                base.narrative === null
                    ? null
                    : {
                          ...base.narrative,
                          summary:
                              '  첫 문장이에요.\r\n둘째 문장이에요.\n셋째 문장이에요.  ',
                      },
        });

        expect(item.summary).toBe(
            '첫 문장이에요.\n둘째 문장이에요.\n셋째 문장이에요.'
        );
    });

    it('요약이 공백뿐이면 null이다', () => {
        const base = publishedArticle();
        const item = buildMarketWrapMailItem({
            ...base,
            summary: '   ',
            narrative: base.narrative && { ...base.narrative, summary: '   ' },
        });

        expect(item.summary).toBeNull();
    });
});

describe('다음 거래일 일정', () => {
    it('발표 시각(UTC)을 한국 시간으로 옮긴다: 08:30 ET는 22:30 KST', () => {
        const item = buildMarketWrapMailItem(
            publishedArticle(
                {},
                snapshotWithSchedule([nextSessionCalendarRow()])
            )
        );

        expect(item.nextSession).toEqual([
            {
                kstDate: '2026-12-10',
                timeKst: '22:30',
                label: '신규 실업수당 청구 건수',
            },
        ]);
    });

    it('한국 날짜가 넘어가는 발표는 다음 날짜로 둔다', () => {
        const item = buildMarketWrapMailItem(
            publishedArticle(
                {},
                snapshotWithSchedule([
                    nextSessionCalendarRow({
                        date: '2026-12-10T15:30:00.000Z',
                    }),
                ])
            )
        );

        expect(item.nextSession[0]).toMatchObject({
            kstDate: '2026-12-11',
            timeKst: '00:30',
        });
    });

    it(`중요도 High가 먼저 자리를 얻고 최대 ${MAIL_ALERT_MARKET_WRAP_MAX_SCHEDULE}줄이며 시각 순으로 낸다`, () => {
        const medium = (hour: number) =>
            nextSessionCalendarRow({
                date: `2026-12-10T${String(hour).padStart(2, '0')}:00:00.000Z`,
                event: `Medium ${hour}`,
                nameKo: `보통 ${hour}`,
            });
        const high = nextSessionCalendarRow({
            date: '2026-12-10T19:00:00.000Z',
            event: 'FOMC Minutes',
            nameKo: '연준 의사록',
            impact: 'High',
        });
        const item = buildMarketWrapMailItem(
            publishedArticle(
                {},
                snapshotWithSchedule([
                    medium(12),
                    medium(13),
                    medium(14),
                    medium(15),
                    medium(16),
                    medium(17),
                    high,
                ])
            )
        );

        expect(item.nextSession).toHaveLength(
            MAIL_ALERT_MARKET_WRAP_MAX_SCHEDULE
        );
        // 일곱 줄 중 High 한 줄이 먼저 들어가고 Medium은 이른 순으로 넷만 남는다. 낸 순서는 시각 순이다.
        expect(item.nextSession.map(row => row.label)).toEqual([
            '보통 12',
            '보통 13',
            '보통 14',
            '보통 15',
            '연준 의사록',
        ]);
    });

    it('시각을 읽을 수 없는 줄은 빼고, 한글 이름이 없으면 영문 이름을 쓴다', () => {
        const item = buildMarketWrapMailItem(
            publishedArticle(
                {},
                snapshotWithSchedule([
                    nextSessionCalendarRow({ date: 'not-a-date' }),
                    nextSessionCalendarRow({ nameKo: '' }),
                ])
            )
        );

        expect(item.nextSession).toEqual([
            {
                kstDate: '2026-12-10',
                timeKst: '22:30',
                label: 'Initial Jobless Claims',
            },
        ]);
    });

    it('일정이 없으면 빈 배열이다(실적·배당락은 시각이 없어 싣지 않는다)', () => {
        expect(buildMarketWrapMailItem(publishedArticle()).nextSession).toEqual(
            []
        );
    });
});

describe('buildMarketWrapMailItem: 시장 기대 한 줄', () => {
    it('v3 글은 다음 FOMC에서 가장 높은 결과를 금리 선물 줄에서 옮긴다', () => {
        const item = buildMarketWrapMailItem(
            publishedArticle({}, buildUsCloseSnapshotV3())
        );

        expect(item.expectation).toEqual({
            steps: 0,
            over: false,
            pct: 80,
            sourceKind: 'futures',
        });
    });

    it('금리 선물 줄이 없으면 예측시장 줄을 쓰고 출처 종류를 그대로 남긴다', () => {
        const base = buildUsCloseSnapshotV3();
        const expectations = base.expectations;
        if (expectations === null) throw new Error('fixture has expectations');
        const item = buildMarketWrapMailItem(
            publishedArticle(
                {},
                {
                    ...base,
                    expectations: {
                        ...expectations,
                        rows: expectations.rows.filter(
                            row => row.sourceKind !== 'futures'
                        ),
                    },
                }
            )
        );

        expect(item.expectation).toEqual({
            steps: 0,
            over: false,
            pct: 85,
            sourceKind: 'prediction_market',
        });
    });

    it('FOMC 줄이 없거나 시장 기대가 없으면 null이다(CPI 줄만 있는 글, 못 모은 v3, v1 글)', () => {
        const base = buildUsCloseSnapshotV3();
        const expectations = base.expectations;
        if (expectations === null) throw new Error('fixture has expectations');
        const onlyCpi = publishedArticle(
            {},
            {
                ...base,
                expectations: {
                    ...expectations,
                    rows: expectations.rows.filter(
                        row => row.meaning.kind === 'macro'
                    ),
                },
            }
        );
        const none = publishedArticle(
            {},
            buildUsCloseSnapshotV3({
                expectations: null,
                missing: ['expectations'],
            })
        );

        expect(
            [onlyCpi, none, publishedArticle()].map(
                article => buildMarketWrapMailItem(article).expectation
            )
        ).toEqual([null, null, null]);
    });

    it('표만 있는 글(data_only)에도 시장 기대 한 줄은 남는다(숫자는 스냅샷에서 온다)', () => {
        const item = buildMarketWrapMailItem(
            dataOnlyArticle(buildUsCloseSnapshotV3())
        );

        expect(item.expectation?.pct).toBe(80);
    });
});

describe('buildMarketWrapMailItem: 주요 이슈', () => {
    it(`글에 박제된 이슈의 앞 ${MAIL_ALERT_MARKET_WRAP_MAX_ISSUES}건을 제목과 슬러그로 옮긴다`, () => {
        const item = buildMarketWrapMailItem(
            publishedArticle(
                {},
                buildUsCloseSnapshotV3({ activeIssues: FIXTURE_ACTIVE_ISSUES })
            )
        );

        expect(item.issues).toEqual(
            FIXTURE_ACTIVE_ISSUES.slice(
                0,
                MAIL_ALERT_MARKET_WRAP_MAX_ISSUES
            ).map(issue => ({ slug: issue.slug, title: issue.title }))
        );
    });

    it('이슈가 없는 v3 글과 v1·v2 글은 빈 배열이다', () => {
        const articles = [
            publishedArticle({}, buildUsCloseSnapshotV3()),
            publishedArticle({}, buildUsCloseSnapshotV2()),
            publishedArticle(),
        ];

        expect(
            articles.map(article => buildMarketWrapMailItem(article).issues)
        ).toEqual([[], [], []]);
    });

    it('표만 있는 글(data_only)에도 이슈 줄은 남는다', () => {
        const item = buildMarketWrapMailItem(
            dataOnlyArticle(
                buildUsCloseSnapshotV3({ activeIssues: FIXTURE_ACTIVE_ISSUES })
            )
        );

        expect(item.issues).toHaveLength(MAIL_ALERT_MARKET_WRAP_MAX_ISSUES);
    });

    it('CFTC 포지션 일정은 메일 일정에서 빼서 실제 발표가 자리를 채운다', () => {
        const rows = [
            nextSessionCalendarRow({
                event: 'CFTC S&P 500 Speculative Net Positions',
                nameKo: 'CFTC S&P 500 투기 순포지션',
                impact: 'High',
            }),
            nextSessionCalendarRow({
                event: 'CFTC Nasdaq 100 Speculative Net Positions',
                nameKo: '',
                impact: 'High',
            }),
            nextSessionCalendarRow(),
        ];

        const item = buildMarketWrapMailItem(
            publishedArticle({}, snapshotWithSchedule(rows))
        );

        expect(item.nextSession.map(row => row.label)).toEqual([
            '신규 실업수당 청구 건수',
        ]);
    });
});

const EARNINGS = [
    {
        symbol: 'ORCL',
        nameKo: '오라클',
        timing: 'amc' as const,
        epsActual: 1.23,
        epsEstimated: 1.1,
        revenueActual: 12_300_000_000,
        revenueEstimated: 12_000_000_000,
        reaction: { session: 'after-hours' as const, changePct: 3.2 },
    },
    ...['AAPL', 'MSFT', 'NVDA'].map(symbol => ({
        symbol,
        nameKo: symbol,
        timing: null,
        epsActual: 2,
        epsEstimated: null,
        revenueActual: null,
        revenueEstimated: null,
        reaction: null,
    })),
];

const REMARKS = ['월러', '트럼프', '파월'].map((speaker, index) => ({
    speaker,
    role: '연준 인사',
    event: null,
    items: [
        {
            summary: `${speaker}의 첫 문장이에요. 둘째 문장이에요.`,
            outlet: 'Reuters',
            sourceId: `news-${index + 1}`,
        },
        { summary: '두 번째 기사예요.', outlet: 'CNBC', sourceId: 'news-9' },
    ],
}));

describe('buildMarketWrapMailItem: 실적 결과·발언', () => {
    const withOutcomes = () =>
        buildMarketWrapMailItem(
            publishedArticle(
                {},
                buildUsCloseSnapshotV3({
                    todayEarnings: EARNINGS,
                    remarks: REMARKS,
                })
            )
        );

    it('실적은 앞 3건을 이름(코드)과 문장 재료로, 발언은 앞 2명의 첫 기사 첫 문장과 매체로 옮긴다', () => {
        const item = withOutcomes();

        expect({ earnings: item.earnings, remarks: item.remarks }).toEqual({
            earnings: [
                {
                    label: '오라클 (ORCL)',
                    detail: '장후 발표, 주당순이익 1.23달러(예상 1.10달러), 매출 123억 달러(예상 120억 달러), 시간외 +3.20%',
                },
                { label: 'AAPL', detail: '주당순이익 2.00달러' },
                { label: 'MSFT', detail: '주당순이익 2.00달러' },
            ],
            remarks: [
                {
                    speaker: '월러',
                    summary: '월러의 첫 문장이에요.',
                    outlet: 'Reuters',
                },
                {
                    speaker: '트럼프',
                    summary: '트럼프의 첫 문장이에요.',
                    outlet: 'Reuters',
                },
            ],
        });
    });

    it('발언은 요약 첫 문장이 그 인물을 말하는 기사만 싣고, 없으면 그 인물 줄을 뺀다', () => {
        const item = buildMarketWrapMailItem(
            publishedArticle(
                {},
                buildUsCloseSnapshotV3({
                    remarks: [
                        {
                            speaker: '트럼프',
                            role: '미국 대통령',
                            event: null,
                            items: [
                                {
                                    summary: '비트코인이 올랐어요.',
                                    outlet: 'KBS',
                                    sourceId: 'news-1',
                                },
                                {
                                    summary: '트럼프 대통령이 관세를 말했어요.',
                                    outlet: 'Reuters',
                                    sourceId: 'news-2',
                                },
                            ],
                        },
                        {
                            speaker: '파월',
                            role: '연준 의장',
                            event: null,
                            items: [
                                {
                                    summary: '시장이 올랐어요.',
                                    outlet: 'CNBC',
                                    sourceId: 'news-3',
                                },
                            ],
                        },
                    ],
                })
            )
        );

        expect(item.remarks).toEqual([
            {
                speaker: '트럼프',
                summary: '트럼프 대통령이 관세를 말했어요.',
                outlet: 'Reuters',
            },
        ]);
    });

    it('쓸 값이 하나도 없는 실적 줄은 뺀다', () => {
        const empty = {
            symbol: 'EMPT',
            nameKo: '빈 회사',
            timing: null,
            epsActual: null,
            epsEstimated: null,
            revenueActual: null,
            revenueEstimated: null,
            reaction: null,
        };

        const item = buildMarketWrapMailItem(
            publishedArticle(
                {},
                buildUsCloseSnapshotV3({
                    todayEarnings: [empty, ...EARNINGS.slice(0, 1)],
                })
            )
        );

        expect(item.earnings.map(row => row.label)).toEqual(['오라클 (ORCL)']);
    });

    it('v3가 아닌 옛 스냅샷에 남은 실적·발언 필드는 싣지 않는다', () => {
        const stale = Object.assign(buildUsCloseSnapshotV2(), {
            todayEarnings: EARNINGS,
            remarks: REMARKS,
        });

        const item = buildMarketWrapMailItem(publishedArticle({}, stale));

        expect({ earnings: item.earnings, remarks: item.remarks }).toEqual({
            earnings: [],
            remarks: [],
        });
    });

    it('옛 스냅샷(v1·v2)과 필드 없는 v3는 빈 배열이다', () => {
        const items = [
            publishedArticle({}, buildUsCloseSnapshotV3()),
            publishedArticle({}, buildUsCloseSnapshotV2()),
            publishedArticle(),
        ].map(article => buildMarketWrapMailItem(article));

        expect(items.map(item => [item.earnings, item.remarks])).toEqual([
            [[], []],
            [[], []],
            [[], []],
        ]);
    });
});
