import { describe, expect, it } from 'vitest';
import { catalogTranslator } from '@/shared/test-utils/catalogTranslator';
import {
    FLAT_CHANGE_THRESHOLD_PCT,
    buildKrCloseTitle,
    buildKrPreopenTitle,
    buildArticleTitle,
    buildPreopenTitle,
    describeChange,
} from '../lib/buildArticleTitle';
import type { QuoteRow } from '../model';
import { FIXTURE_INDICES } from './fixtures/usCloseSnapshot';

const NAMESPACE = 'entities.market-article.title';
const t = catalogTranslator(NAMESPACE);

const row = (symbol: string, changePct: number): QuoteRow => ({
    symbol,
    nameKo: symbol,
    price: 1,
    changePct,
    asOf: null,
});

const date = (month: number, day: number) => t('date', { month, day });
const spx = (change: string) =>
    t('indexChange', { name: t('indexSpx'), change });
const ndx = (change: string) =>
    t('indexChange', { name: t('indexNdx'), change });

describe('describeChange', () => {
    it('양수는 상승, 음수는 하락 문구에 소수 둘째 자리 절댓값을 넣는다(부호 문자 없음)', () => {
        expect(describeChange(1.234, t)).toBe(t('up', { pct: '1.23' }));
        expect(describeChange(-2.5, t)).toBe(t('down', { pct: '2.50' }));
        expect(describeChange(-2.5, t)).not.toMatch(/[+-]/);
    });

    it('운영 형태의 반올림 전 부동소수를 소수 둘째 자리로 보인다', () => {
        expect(describeChange(0.159999, t)).toBe(t('up', { pct: '0.16' }));
        expect(describeChange(-0.2143000000000001, t)).toBe(
            t('down', { pct: '0.21' })
        );
    });

    it('절댓값이 0.05 미만이면 보합이다', () => {
        expect(FLAT_CHANGE_THRESHOLD_PCT).toBe(0.05);
        expect(describeChange(0, t)).toBe(t('flat'));
        expect(describeChange(0.0312000000000001, t)).toBe(t('flat'));
        expect(describeChange(-0.0499999, t)).toBe(t('flat'));
    });

    it('경계값 0.05 이상은 보합이 아니다(양쪽 부호)', () => {
        expect(describeChange(0.05, t)).toBe(t('up', { pct: '0.05' }));
        expect(describeChange(-0.05, t)).toBe(t('down', { pct: '0.05' }));
    });

    it('음의 0은 "-0.00%"가 아니라 보합이다', () => {
        expect(describeChange(-0, t)).toBe(t('flat'));
    });
});

describe('buildArticleTitle', () => {
    it('날짜와 두 지수의 등락을 제목에 넣는다(운영 형태 부동소수)', () => {
        expect(
            buildArticleTitle(
                { sessionDate: '2026-12-09', indices: FIXTURE_INDICES },
                t
            )
        ).toBe(
            t('closeWithTwo', {
                date: date(12, 9),
                first: spx(t('flat')),
                second: ndx(t('up', { pct: '0.16' })),
            })
        );
    });

    it('월·일의 앞자리 0을 채우지 않는다', () => {
        expect(
            buildArticleTitle({ sessionDate: '2027-01-05', indices: [] }, t)
        ).toBe(t('close', { date: date(1, 5) }));
        expect(
            buildArticleTitle({ sessionDate: '2026-11-30', indices: [] }, t)
        ).toBe(t('close', { date: date(11, 30) }));
    });

    it('하락과 상승이 섞이면 각 지수의 방향을 따로 쓴다', () => {
        expect(
            buildArticleTitle(
                {
                    sessionDate: '2026-12-10',
                    indices: [row('GSPC', -1.4567), row('IXIC', 0.5)],
                },
                t
            )
        ).toBe(
            t('closeWithTwo', {
                date: date(12, 10),
                first: spx(t('down', { pct: '1.46' })),
                second: ndx(t('up', { pct: '0.50' })),
            })
        );
    });

    it('캐럿이 붙은 심볼(^GSPC)도 같은 지수로 읽는다', () => {
        expect(
            buildArticleTitle(
                {
                    sessionDate: '2026-12-10',
                    indices: [row('^GSPC', 2.0), row('^IXIC', -2.0)],
                },
                t
            )
        ).toBe(
            t('closeWithTwo', {
                date: date(12, 10),
                first: spx(t('up', { pct: '2.00' })),
                second: ndx(t('down', { pct: '2.00' })),
            })
        );
    });

    it('한 지수만 있으면 그 지수만 쓰고, 둘 다 없으면 날짜만 쓴다', () => {
        expect(
            buildArticleTitle(
                {
                    sessionDate: '2026-12-10',
                    indices: [row('IXIC', 0.7)],
                },
                t
            )
        ).toBe(
            t('closeWithOne', {
                date: date(12, 10),
                index: ndx(t('up', { pct: '0.70' })),
            })
        );
        expect(
            buildArticleTitle(
                {
                    sessionDate: '2026-12-10',
                    indices: [row('DJI', 0.7)],
                },
                t
            )
        ).toBe(t('close', { date: date(12, 10) }));
    });

    it('줄표와 가운뎃점을 쓰지 않는다(UW-6)', () => {
        const title = buildArticleTitle(
            { sessionDate: '2026-12-09', indices: FIXTURE_INDICES },
            t
        );
        expect(title).not.toMatch(/[—–·]/);
    });

    it('번역자가 로케일을 정한다: 영어 카탈로그로도 같은 구조의 제목이 나온다', () => {
        const en = catalogTranslator(NAMESPACE, 'en');
        const title = buildArticleTitle(
            { sessionDate: '2026-12-09', indices: FIXTURE_INDICES },
            en
        );
        expect(title).toBe(
            en('closeWithTwo', {
                date: en('date', { month: 12, day: 9 }),
                first: en('indexChange', {
                    name: en('indexSpx'),
                    change: en('flat'),
                }),
                second: en('indexChange', {
                    name: en('indexNdx'),
                    change: en('up', { pct: '0.16' }),
                }),
            })
        );
        expect(title).not.toBe(
            buildArticleTitle(
                { sessionDate: '2026-12-09', indices: FIXTURE_INDICES },
                t
            )
        );
    });
});

describe('buildPreopenTitle', () => {
    const futuresSpx = (change: string) =>
        t('indexChange', { name: t('futuresSpx'), change });
    const futuresNdx = (change: string) =>
        t('indexChange', { name: t('futuresNdx'), change });

    it('날짜와 S&P 500·나스닥 100 선물의 등락을 제목에 넣는다(운영 형태 부동소수)', () => {
        expect(
            buildPreopenTitle(
                {
                    sessionDate: '2026-12-10',
                    futures: [
                        row('ES=F', 0.3012345),
                        row('NQ=F', -0.4511111111),
                        row('YM=F', 1),
                    ],
                },
                t
            )
        ).toBe(
            t('preopenWithTwo', {
                date: date(12, 10),
                // 더 크게 움직인 나스닥 100 선물(0.45%)이 먼저다.
                first: futuresNdx(t('down', { pct: '0.45' })),
                second: futuresSpx(t('up', { pct: '0.30' })),
            })
        );
    });

    it('등락 폭이 같으면 S&P 500 선물이 먼저다', () => {
        expect(
            buildPreopenTitle(
                {
                    sessionDate: '2026-12-10',
                    futures: [row('NQ=F', 0.4), row('ES=F', -0.4)],
                },
                t
            )
        ).toBe(
            t('preopenWithTwo', {
                date: date(12, 10),
                first: futuresSpx(t('down', { pct: '0.40' })),
                second: futuresNdx(t('up', { pct: '0.40' })),
            })
        );
    });

    it('한 선물만 있으면 그것만 싣는다', () => {
        expect(
            buildPreopenTitle(
                { sessionDate: '2026-12-10', futures: [row('NQ=F', 0.02)] },
                t
            )
        ).toBe(
            t('preopenWithOne', {
                date: date(12, 10),
                index: futuresNdx(t('flat')),
            })
        );
    });

    it('제목에 올리지 않는 선물만 있거나 없으면 날짜만 남는다', () => {
        const expected = t('preopen', { date: date(12, 10) });
        expect(
            buildPreopenTitle(
                { sessionDate: '2026-12-10', futures: [row('YM=F', 1)] },
                t
            )
        ).toBe(expected);
        expect(
            buildPreopenTitle({ sessionDate: '2026-12-10', futures: [] }, t)
        ).toBe(expected);
    });

    it('카탈로그 문구로 읽으면 "12월 10일 미국 증시 개장 전: S&P 500 선물 0.30% 상승"이다', () => {
        expect(
            buildPreopenTitle(
                {
                    sessionDate: '2026-12-10',
                    futures: [row('ES=F', 0.3012345)],
                },
                t
            )
        ).toBe('12월 10일 미국 증시 개장 전: S&P 500 선물 0.30% 상승');
    });
});

describe('buildKrCloseTitle', () => {
    const kospi = (change: string) =>
        t('indexChange', { name: t('indexKospi'), change });
    const kosdaq = (change: string) =>
        t('indexChange', { name: t('indexKosdaq'), change });

    it('날짜와 코스피·코스닥 등락을 제목에 넣는다', () => {
        const title = buildKrCloseTitle(
            {
                sessionDate: '2026-12-11',
                indices: [row('KQ11', -0.8044), row('KS11', 1.2012)],
            },
            t
        );

        expect(title).toBe(
            t('krCloseWithTwo', {
                date: date(12, 11),
                first: kospi(t('up', { pct: '1.20' })),
                second: kosdaq(t('down', { pct: '0.80' })),
            })
        );
    });

    it('카탈로그 문구는 `12월 11일 코스피 마감: 코스피 1.20% 상승, 코스닥 0.80% 하락`이다', () => {
        const title = buildKrCloseTitle(
            {
                sessionDate: '2026-12-11',
                indices: [row('KS11', 1.2012), row('KQ11', -0.8044)],
            },
            t
        );

        expect(title).toBe(
            '12월 11일 코스피 마감: 코스피 1.20% 상승, 코스닥 0.80% 하락'
        );
    });

    it('캐럿이 붙은 심볼도 같은 지수로 본다', () => {
        const title = buildKrCloseTitle(
            {
                sessionDate: '2026-12-11',
                indices: [row('^KS11', 1.2012), row('^KQ11', -0.8044)],
            },
            t
        );

        expect(title).toContain(kospi(t('up', { pct: '1.20' })));
    });

    it('코스닥 시세가 없으면 코스피 하나만 싣는다', () => {
        expect(
            buildKrCloseTitle(
                { sessionDate: '2026-12-11', indices: [row('KS11', 0)] },
                t
            )
        ).toBe(
            t('krCloseWithOne', {
                date: date(12, 11),
                index: kospi(t('flat')),
            })
        );
    });

    it('두 지수 모두 없으면 날짜만 남긴다', () => {
        expect(
            buildKrCloseTitle({ sessionDate: '2026-12-11', indices: [] }, t)
        ).toBe(t('krClose', { date: date(12, 11) }));
    });

    it('미국 지수 행은 제목에 쓰지 않는다', () => {
        expect(
            buildKrCloseTitle(
                { sessionDate: '2026-12-11', indices: [row('GSPC', 1)] },
                t
            )
        ).toBe(t('krClose', { date: date(12, 11) }));
    });
});

/** 전 거래일 22시 KST의 야간 체결. */
const NIGHT_TRADE = '2026-12-10T13:00:00.000Z';
/** 실제 응답처럼 전 거래일 15시 35분 KST에 멈춘 종가. */
const PREVIOUS_CLOSE_TRADE = '2026-12-10T06:35:00.000Z';

describe('buildKrPreopenTitle', () => {
    const overnight = (rows: QuoteRow[]) => ({
        sessionDate: '2026-12-11',
        usOvernight: {
            sessionDate: '2026-12-10',
            title: '12월 10일 미국 증시 마감',
            path: '/market/daily/us/2026-12-10',
            rows,
        },
    });

    it('간밤 S&P 500과 나스닥의 등락을 싣는다', () => {
        expect(
            buildKrPreopenTitle(
                overnight([row('GSPC', 0.3), row('IXIC', -0.45)]),
                t
            )
        ).toBe(
            t('krPreopenWithTwo', {
                date: date(12, 11),
                first: spx(t('up', { pct: '0.30' })),
                second: ndx(t('down', { pct: '0.45' })),
            })
        );
    });

    describe('한국 지표를 간밤 미국보다 앞세운다', () => {
        const kr = (symbol: string, changePct: number) =>
            symbol === 'KS200FUT'
                ? { ...row(symbol, changePct), asOf: NIGHT_TRADE }
                : row(symbol, changePct);
        const withUs = overnight([row('GSPC', 0.3), row('IXIC', -0.45)]);

        it('코스피 200 선물이 있으면 선물을 맨 앞에, 간밤 S&P 500을 뒤에 둔다', () => {
            expect(
                buildKrPreopenTitle(
                    {
                        ...withUs,
                        futures: [kr('KS200FUT', 0.8)],
                        fx: [kr('USDKRW', -1.2)],
                    },
                    t
                )
            ).toBe(
                t('krPreopenLead', {
                    date: date(12, 11),
                    kr: t('indexChange', {
                        name: t('futuresKospi200'),
                        change: t('up', { pct: '0.80' }),
                    }),
                    us: spx(t('up', { pct: '0.30' })),
                })
            );
        });

        it('전 거래일 종가에 멈춘 선물이 환율보다 작게 움직였으면 환율을 앞세운다', () => {
            expect(
                buildKrPreopenTitle(
                    {
                        ...withUs,
                        futures: [
                            {
                                ...row('KS200FUT', 0.5),
                                asOf: PREVIOUS_CLOSE_TRADE,
                            },
                        ],
                        fx: [kr('USDKRW', -1.2)],
                    },
                    t
                )
            ).toBe(
                t('krPreopenLead', {
                    date: date(12, 11),
                    kr: t('indexChange', {
                        name: t('fxUsdKrw'),
                        change: t('down', { pct: '1.20' }),
                    }),
                    us: spx(t('up', { pct: '0.30' })),
                })
            );
        });

        it('멈춘 선물이 -5.55%인 날 환율 0.44%가 제목을 차지하지 않는다(간밤 미국 지수가 앞선다)', () => {
            expect(
                buildKrPreopenTitle(
                    {
                        ...withUs,
                        futures: [
                            {
                                ...row('KS200FUT', -5.55),
                                asOf: PREVIOUS_CLOSE_TRADE,
                            },
                        ],
                        fx: [kr('USDKRW', -0.44)],
                    },
                    t
                )
            ).toBe(
                t('krPreopenWithTwo', {
                    date: date(12, 11),
                    first: spx(t('up', { pct: '0.30' })),
                    second: ndx(t('down', { pct: '0.45' })),
                })
            );
        });

        it('환율이 1% 미만으로 움직이면 선물이 없어도 간밤 미국 지수를 앞세운다', () => {
            expect(
                buildKrPreopenTitle({ ...withUs, fx: [kr('USDKRW', -0.44)] }, t)
            ).toBe(
                t('krPreopenWithTwo', {
                    date: date(12, 11),
                    first: spx(t('up', { pct: '0.30' })),
                    second: ndx(t('down', { pct: '0.45' })),
                })
            );
        });

        it('간밤 미국 지수가 없으면 작은 환율 등락이라도 날짜만 남기지 않고 환율을 싣는다', () => {
            expect(
                buildKrPreopenTitle(
                    {
                        sessionDate: '2026-12-11',
                        usOvernight: null,
                        fx: [kr('USDKRW', -0.44)],
                    },
                    t
                )
            ).toBe(
                t('krPreopenLeadOnly', {
                    date: date(12, 11),
                    kr: t('indexChange', {
                        name: t('fxUsdKrw'),
                        change: t('down', { pct: '0.44' }),
                    }),
                })
            );
        });

        it('선물이 없으면 원/달러 환율을 앞세운다', () => {
            expect(
                buildKrPreopenTitle({ ...withUs, fx: [kr('USDKRW', -1.2)] }, t)
            ).toBe(
                t('krPreopenLead', {
                    date: date(12, 11),
                    kr: t('indexChange', {
                        name: t('fxUsdKrw'),
                        change: t('down', { pct: '1.20' }),
                    }),
                    us: spx(t('up', { pct: '0.30' })),
                })
            );
        });

        it('선물 목록에서 코스피 200 선물이 아닌 앞선 행은 건너뛰고 그 행을 찾는다', () => {
            expect(
                buildKrPreopenTitle(
                    {
                        ...withUs,
                        futures: [kr('NQ=F', 2.5), kr('KS200FUT', 0.8)],
                    },
                    t
                )
            ).toBe(
                t('krPreopenLead', {
                    date: date(12, 11),
                    kr: t('indexChange', {
                        name: t('futuresKospi200'),
                        change: t('up', { pct: '0.80' }),
                    }),
                    us: spx(t('up', { pct: '0.30' })),
                })
            );
        });

        it('코스피 200 선물 행이 없으면 다른 선물 행으로 대신하지 않고 환율을 앞세운다', () => {
            expect(
                buildKrPreopenTitle(
                    {
                        ...withUs,
                        futures: [kr('NQ=F', 2.5)],
                        fx: [kr('USDKRW', -1.2)],
                    },
                    t
                )
            ).toBe(
                t('krPreopenLead', {
                    date: date(12, 11),
                    kr: t('indexChange', {
                        name: t('fxUsdKrw'),
                        change: t('down', { pct: '1.20' }),
                    }),
                    us: spx(t('up', { pct: '0.30' })),
                })
            );
        });

        it('환율 목록에서 원/달러가 아닌 앞선 행은 건너뛰고 원/달러 행을 찾는다', () => {
            expect(
                buildKrPreopenTitle(
                    {
                        ...withUs,
                        fx: [kr('JPYKRW', 3.1), kr('USDKRW', -1.2)],
                    },
                    t
                )
            ).toBe(
                t('krPreopenLead', {
                    date: date(12, 11),
                    kr: t('indexChange', {
                        name: t('fxUsdKrw'),
                        change: t('down', { pct: '1.20' }),
                    }),
                    us: spx(t('up', { pct: '0.30' })),
                })
            );
        });

        it('원/달러 행이 없으면 다른 환율 행으로 대신하지 않는다', () => {
            expect(
                buildKrPreopenTitle({ ...withUs, fx: [kr('JPYKRW', 3.1)] }, t)
            ).toBe(
                t('krPreopenWithTwo', {
                    date: date(12, 11),
                    first: spx(t('up', { pct: '0.30' })),
                    second: ndx(t('down', { pct: '0.45' })),
                })
            );
        });

        it('간밤 S&P 500이 없으면 한국 지표만 싣는다', () => {
            expect(
                buildKrPreopenTitle(
                    {
                        sessionDate: '2026-12-11',
                        usOvernight: null,
                        futures: [kr('KS200FUT', 0)],
                    },
                    t
                )
            ).toBe(
                t('krPreopenLeadOnly', {
                    date: date(12, 11),
                    kr: t('indexChange', {
                        name: t('futuresKospi200'),
                        change: t('flat'),
                    }),
                })
            );
        });

        it('간밤 미국이 없고 멈춘 선물이 환율보다 크게 움직였으면 전 거래일 선물을 앞세운다', () => {
            expect(
                buildKrPreopenTitle(
                    {
                        sessionDate: '2026-12-14',
                        usOvernight: null,
                        futures: [
                            {
                                ...row('KS200FUT', -5.55),
                                asOf: PREVIOUS_CLOSE_TRADE,
                            },
                        ],
                        fx: [kr('USDKRW', -0.37)],
                    },
                    t
                )
            ).toBe(
                t('krPreopenLeadOnly', {
                    date: date(12, 14),
                    kr: t('indexChange', {
                        name: t('futuresKospi200Previous'),
                        change: t('down', { pct: '5.55' }),
                    }),
                })
            );
        });

        it('간밤 미국이 없고 환율이 멈춘 선물보다 크게 움직였으면 환율을 앞세운다', () => {
            expect(
                buildKrPreopenTitle(
                    {
                        sessionDate: '2026-12-14',
                        usOvernight: null,
                        futures: [
                            {
                                ...row('KS200FUT', 0.2),
                                asOf: PREVIOUS_CLOSE_TRADE,
                            },
                        ],
                        fx: [kr('USDKRW', 1.2)],
                    },
                    t
                )
            ).toBe(
                t('krPreopenLeadOnly', {
                    date: date(12, 14),
                    kr: t('indexChange', {
                        name: t('fxUsdKrw'),
                        change: t('up', { pct: '1.20' }),
                    }),
                })
            );
        });

        it('간밤 미국이 없고 환율 행도 없으면 멈춘 선물만 전 거래일로 밝혀 싣는다', () => {
            expect(
                buildKrPreopenTitle(
                    {
                        sessionDate: '2026-12-14',
                        usOvernight: null,
                        futures: [
                            {
                                ...row('KS200FUT', 0.2),
                                asOf: PREVIOUS_CLOSE_TRADE,
                            },
                        ],
                        fx: [],
                    },
                    t
                )
            ).toContain(t('futuresKospi200Previous'));
        });

        it('환율이 정확히 1%면 간밤 미국 지수 앞에 싣는다', () => {
            expect(
                buildKrPreopenTitle({ ...withUs, fx: [kr('USDKRW', 1)] }, t)
            ).toBe(
                t('krPreopenLead', {
                    date: date(12, 11),
                    kr: t('indexChange', {
                        name: t('fxUsdKrw'),
                        change: t('up', { pct: '1.00' }),
                    }),
                    us: spx(t('up', { pct: '0.30' })),
                })
            );
        });

        it('멈춘 선물과 환율이 같은 크기로 움직이면 환율을 앞세운다', () => {
            expect(
                buildKrPreopenTitle(
                    {
                        ...withUs,
                        futures: [
                            {
                                ...row('KS200FUT', -1.2),
                                asOf: PREVIOUS_CLOSE_TRADE,
                            },
                        ],
                        fx: [kr('USDKRW', 1.2)],
                    },
                    t
                )
            ).toBe(
                t('krPreopenLead', {
                    date: date(12, 11),
                    kr: t('indexChange', {
                        name: t('fxUsdKrw'),
                        change: t('up', { pct: '1.20' }),
                    }),
                    us: spx(t('up', { pct: '0.30' })),
                })
            );
        });

        it('환율이 1%를 넘어도 멈춘 선물이 더 크게 움직였으면 간밤 미국 지수가 앞선다', () => {
            expect(
                buildKrPreopenTitle(
                    {
                        ...withUs,
                        futures: [
                            {
                                ...row('KS200FUT', -5.55),
                                asOf: PREVIOUS_CLOSE_TRADE,
                            },
                        ],
                        fx: [kr('USDKRW', 1.2)],
                    },
                    t
                )
            ).toBe(
                t('krPreopenWithTwo', {
                    date: date(12, 11),
                    first: spx(t('up', { pct: '0.30' })),
                    second: ndx(t('down', { pct: '0.45' })),
                })
            );
        });

        it('간밤 미국이 없고 작은 환율이 멈춘 선물보다 크면 환율을 앞세운다', () => {
            expect(
                buildKrPreopenTitle(
                    {
                        sessionDate: '2026-12-14',
                        usOvernight: null,
                        futures: [
                            {
                                ...row('KS200FUT', 0.1),
                                asOf: PREVIOUS_CLOSE_TRADE,
                            },
                        ],
                        fx: [kr('USDKRW', 0.5)],
                    },
                    t
                )
            ).toBe(
                t('krPreopenLeadOnly', {
                    date: date(12, 14),
                    kr: t('indexChange', {
                        name: t('fxUsdKrw'),
                        change: t('up', { pct: '0.50' }),
                    }),
                })
            );
        });

        it('간밤 미국이 없고 멈춘 선물과 환율이 같은 크기면 전 거래일 선물을 앞세운다', () => {
            expect(
                buildKrPreopenTitle(
                    {
                        sessionDate: '2026-12-14',
                        usOvernight: null,
                        futures: [
                            {
                                ...row('KS200FUT', 0.5),
                                asOf: PREVIOUS_CLOSE_TRADE,
                            },
                        ],
                        fx: [kr('USDKRW', -0.5)],
                    },
                    t
                )
            ).toBe(
                t('krPreopenLeadOnly', {
                    date: date(12, 14),
                    kr: t('indexChange', {
                        name: t('futuresKospi200Previous'),
                        change: t('up', { pct: '0.50' }),
                    }),
                })
            );
        });

        it('한국 지표가 모두 없으면 예전처럼 간밤 두 지수를 싣는다', () => {
            expect(
                buildKrPreopenTitle({ ...withUs, futures: [], fx: [] }, t)
            ).toBe(
                t('krPreopenWithTwo', {
                    date: date(12, 11),
                    first: spx(t('up', { pct: '0.30' })),
                    second: ndx(t('down', { pct: '0.45' })),
                })
            );
        });

        it('제목이 한국 지표로 시작해 미국 마감 글 제목과 달라진다', () => {
            const krTitle = buildKrPreopenTitle(
                { ...withUs, fx: [kr('USDKRW', -1.2)] },
                t
            );
            const usTitle = buildArticleTitle(
                {
                    sessionDate: '2026-12-10',
                    indices: [row('GSPC', 0.3), row('IXIC', -0.45)],
                },
                t
            );

            expect(krTitle.split(': ')[1]).toMatch(/^원\/달러/);
            expect(krTitle.split(': ')[1]).not.toBe(usTitle.split(': ')[1]);
        });
    });

    it('한 지수만 있으면 하나만 싣는다', () => {
        expect(buildKrPreopenTitle(overnight([row('IXIC', 0.2)]), t)).toBe(
            t('krPreopenWithOne', {
                date: date(12, 11),
                index: ndx(t('up', { pct: '0.20' })),
            })
        );
    });

    it('다우만 있으면 제목에 올리지 않고 날짜만 남긴다', () => {
        expect(buildKrPreopenTitle(overnight([row('DJI', 1)]), t)).toBe(
            t('krPreopen', { date: date(12, 11) })
        );
    });

    it('간밤 미국 장이 없으면 날짜만 남긴다', () => {
        expect(
            buildKrPreopenTitle(
                { sessionDate: '2026-12-11', usOvernight: null },
                t
            )
        ).toBe(t('krPreopen', { date: date(12, 11) }));
    });
});
