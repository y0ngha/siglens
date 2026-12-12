import { describe, expect, it } from 'vitest';
import type { MarketNewsRow } from '@/entities/market-news/model';
import {
    buildRemarks,
    matchRemarkRows,
    remarkSummaryOf,
    type RemarkTarget,
} from '../lib/matchRemarks';
import {
    KR_FIXED_SPEAKERS,
    US_FIXED_SPEAKERS,
    speakersFromCalendar,
} from '../lib/remarkSpeakers';
import type { MarketArticleSource } from '../model';
import { remarkNewsRow } from './fixtures/remarkNews';

const WINDOW = {
    sinceMs: Date.parse('2026-12-09T05:00:00Z'),
    untilMs: Date.parse('2026-12-10T01:00:00Z'),
};

const fedTargets = (event: string): RemarkTarget[] =>
    speakersFromCalendar([{ event }], e => e).map(({ speaker, eventKo }) => ({
        speaker,
        eventKo,
    }));

const speaker = (key: string) => {
    const found = [...US_FIXED_SPEAKERS, ...KR_FIXED_SPEAKERS].find(
        item => item.key === key
    );
    if (found === undefined) throw new Error(key);
    return found;
};

/** 기사 한 건이 그 인물의 발언 기사로 뽑히는가(`matchRemarkRows`의 판정). */
const isRemarkAbout = (
    target: RemarkTarget['speaker'],
    row: MarketNewsRow
): boolean =>
    matchRemarkRows([{ speaker: target, eventKo: null }], [row], WINDOW)
        .length > 0;

describe('speakersFromCalendar', () => {
    it('연설 이벤트의 연준 인물과 재무장관을 뽑고 같은 인물은 한 번만 낸다', () => {
        const result = speakersFromCalendar(
            [
                { event: 'Fed Goolsbee Speech' },
                { event: 'Fed Goolsbee Speaks' },
                { event: 'Treasury Secretary Bessent Speaks' },
                { event: 'Core CPI MoM' },
            ],
            event => `KO:${event}`
        );

        expect(
            result.map(({ speaker: s, eventKo }) => [s.key, eventKo])
        ).toEqual([
            ['fed:Goolsbee', 'KO:Fed Goolsbee Speech'],
            ['bessent', 'KO:Treasury Secretary Bessent Speaks'],
        ]);
    });

    it('연설이 아닌 일정에 이름이 있어도 뽑지 않는다', () => {
        expect(
            speakersFromCalendar([{ event: 'Powell Index Rebalance' }], e => e)
        ).toEqual([]);
    });

    it('성 없는 FOMC 기자회견 일정은 현직 의장의 일이다', () => {
        const keys = (event: string) =>
            speakersFromCalendar([{ event }], e => e).map(({ speaker: s }) => [
                s.key,
                s.role,
            ]);

        expect(keys('FOMC Press Conference')).toEqual([
            ['fed:Warsh', '연준 의장'],
        ]);
        expect(keys('Press Conference')).toEqual([['fed:Warsh', '연준 의장']]);
        expect(keys('ECB Press Conference')).toEqual([]);
    });

    it('일정에서 뽑은 연준 인물은 의장만 의장이고 나머지는 연준 인사다', () => {
        const roleOf = (event: string) =>
            speakersFromCalendar([{ event }], e => e).map(
                ({ speaker: s }) => s.role
            );

        expect(roleOf('Fed Warsh Speech')).toEqual(['연준 의장']);
        expect(roleOf('Fed Waller Speech')).toEqual(['연준 인사']);
    });

    it('미국 글의 고정 인물에 대통령과 현직 연준 의장이 있다', () => {
        expect(US_FIXED_SPEAKERS.map(item => item.key)).toEqual([
            'trump',
            'fed:Warsh',
        ]);
    });
});

describe('isRemarkAbout', () => {
    const fed = () => fedTargets('Fed Cook Speech')[0].speaker;
    const waller = () => fedTargets('Fed Waller Speech')[0].speaker;

    it('영문 성과 연준 문맥, 발언 단서가 함께 있으면 맞다', () => {
        expect(
            isRemarkAbout(
                fed(),
                remarkNewsRow(1, {
                    titleEn: 'Fed Governor Cook says inflation risks persist',
                })
            )
        ).toBe(true);
    });

    it('동명이인(애플 CEO 쿡)은 연준 문맥이 없어 거른다', () => {
        expect(
            isRemarkAbout(
                fed(),
                remarkNewsRow(1, {
                    titleEn: 'Apple CEO Tim Cook says iPhone demand is strong',
                    summaryKo: '팀 쿡은 아이폰 수요가 강하다고 말했어요.',
                })
            )
        ).toBe(false);
    });

    it('한글은 연준 직함이 붙은 꼴만 이름으로 본다', () => {
        expect(
            isRemarkAbout(
                waller(),
                remarkNewsRow(1, {
                    titleEn: 'x',
                    titleKo: '월러 연준 이사 "금리 인하 서두를 필요 없다"',
                    summaryKo: '월러 이사는 연준의 속도를 말했어요.',
                })
            )
        ).toBe(true);
        expect(
            isRemarkAbout(
                waller(),
                remarkNewsRow(2, {
                    titleEn: 'x',
                    titleKo: '월러스 은행 실적 발표, 연준 언급',
                    summaryKo: '월러스 은행은 말했어요.',
                })
            )
        ).toBe(false);
    });

    it('발언 단서가 없는 스친 언급은 거른다', () => {
        expect(
            isRemarkAbout(
                waller(),
                remarkNewsRow(1, {
                    titleEn: 'Fed Waller schedule for next week',
                    summaryKo: '다음 주 일정이에요.',
                })
            )
        ).toBe(false);
    });

    it('트럼프는 제목에 있고 시장 주제어가 있어야 하며 트럼프 미디어는 제외한다', () => {
        const trump = speaker('trump');
        expect(
            isRemarkAbout(
                trump,
                remarkNewsRow(1, {
                    titleEn: 'Trump says tariffs on China will rise',
                    summaryKo: '트럼프 대통령이 중국 관세를 올린다고 말했어요.',
                })
            )
        ).toBe(true);
        expect(
            isRemarkAbout(
                trump,
                remarkNewsRow(2, {
                    titleEn: 'Trump Media says stock sale approved',
                })
            )
        ).toBe(false);
        // 요약에만 이름이 있으면 거른다.
        expect(
            isRemarkAbout(
                trump,
                remarkNewsRow(3, {
                    titleEn: 'Tariffs weigh on stocks, the president said',
                    summaryKo: '트럼프 대통령이 관세를 언급했어요.',
                })
            )
        ).toBe(false);
    });

    describe('한글 연준 인사 별칭', () => {
        const barr = () => fedTargets('Fed Barr Speech')[0].speaker;
        const cook = () => fedTargets('Fed Cook Speech')[0].speaker;
        const koRow = (titleKo: string) =>
            remarkNewsRow(1, { titleEn: 'x', titleKo, summaryKo: null });

        it('직함 없이 `연준 바로`처럼 낱말이 겹친 글은 바(Barr)가 아니다', () => {
            expect(
                isRemarkAbout(barr(), koRow('연준 바로 금리 인하 말했다'))
            ).toBe(false);
            expect(isRemarkAbout(cook(), koRow('연준 쿡다운 말했다'))).toBe(
                false
            );
        });

        it('`바 위원회`는 직함 위원이 아니다', () => {
            expect(
                isRemarkAbout(barr(), koRow('연준 해외 바 위원회 금리 말했다'))
            ).toBe(false);
        });

        it('직함이 붙은 접두·접미 꼴은 맞다', () => {
            expect(
                isRemarkAbout(
                    barr(),
                    koRow('연준 부의장 바 "자본 규제 완화 말했다"')
                )
            ).toBe(true);
            expect(
                isRemarkAbout(
                    barr(),
                    koRow('연준 바 부의장 "규제 완화" 말했다')
                )
            ).toBe(true);
            expect(
                isRemarkAbout(cook(), koRow('쿡 연준 이사 "인플레이션 경고"'))
            ).toBe(true);
        });
    });

    describe('흔한 성(동명이인)', () => {
        const cook = () => fedTargets('Fed Cook Speech')[0].speaker;

        it('애플 CEO 팀 쿡은 제목에 Fed가 있어도 연준 인사가 아니다', () => {
            expect(
                isRemarkAbout(
                    cook(),
                    remarkNewsRow(1, {
                        titleEn:
                            "Apple's Tim Cook said he hopes the Fed cuts rates",
                        summaryKo: null,
                    })
                )
            ).toBe(false);
        });

        it('연준 직함이 붙은 꼴이나 전체 이름이면 맞다', () => {
            expect(
                isRemarkAbout(
                    cook(),
                    remarkNewsRow(1, {
                        titleEn: "Fed's Cook says inflation risks persist",
                        summaryKo: null,
                    })
                )
            ).toBe(true);
            expect(
                isRemarkAbout(
                    cook(),
                    remarkNewsRow(2, {
                        titleEn: 'Fed Lisa Cook warns on rates',
                        summaryKo: null,
                    })
                )
            ).toBe(true);
        });

        it('연준 문맥어가 제목에 없거나, 따옴표만 있고 발언 단서가 없으면 거른다', () => {
            expect(
                isRemarkAbout(
                    cook(),
                    remarkNewsRow(1, {
                        titleEn: 'Lisa Cook says inflation risks persist',
                        summaryKo: '연준 이사가 말했어요.',
                    })
                )
            ).toBe(false);
            expect(
                isRemarkAbout(
                    cook(),
                    remarkNewsRow(2, {
                        titleEn: 'Fed Governor Cook: "inflation"',
                        summaryKo: null,
                    })
                )
            ).toBe(false);
        });
    });

    it('트럼프 기사는 요약이 있으면 요약도 트럼프나 시장 이야기여야 한다(제목 스침 거름)', () => {
        const trump = speaker('trump');
        expect(
            isRemarkAbout(
                trump,
                remarkNewsRow(1, {
                    titleEn: 'Trump says tariffs on China will rise',
                    summaryKo: '비트코인이 하루 만에 올랐다는 소식이에요.',
                })
            )
        ).toBe(false);
        expect(
            isRemarkAbout(
                trump,
                remarkNewsRow(2, {
                    titleEn: 'Trump says tariffs on China will rise',
                    summaryKo: '대통령이 중국 관세를 올린다고 말했어요.',
                })
            )
        ).toBe(true);
    });

    it('한은 총재는 별칭이 직함이라 문맥어 없이도 맞는다', () => {
        expect(
            isRemarkAbout(
                speaker('bok-governor'),
                remarkNewsRow(1, {
                    titleKo: '한은 총재 "환율 변동성 주시"',
                    summaryKo: '총재는 시장 안정에 집중한다고 밝혔어요.',
                })
            )
        ).toBe(true);
    });
});

describe('remarkSummaryOf', () => {
    it('요약도 제목도 비어 있으면 쓸 문장이 없다', () => {
        expect(
            remarkSummaryOf(
                remarkNewsRow(1, {
                    titleEn: '  ',
                    titleKo: '',
                    summaryKo: null,
                })
            )
        ).toBeNull();
    });

    it('요약이 없으면 한국어 제목, 그것도 없으면 영문 제목이다', () => {
        expect(remarkSummaryOf(remarkNewsRow(1, { summaryKo: null }))).toBe(
            '헤드라인 1'
        );
        expect(
            remarkSummaryOf(remarkNewsRow(1, { summaryKo: null, titleKo: ' ' }))
        ).toBe('Headline 1');
    });
});

describe('isRemarkAbout 가드', () => {
    const koreanize = (event: string) => event;
    const bessent = () =>
        speakersFromCalendar(
            [{ event: 'Treasury Secretary Bessent Speaks' }],
            koreanize
        )[0].speaker;
    const cook = () =>
        speakersFromCalendar([{ event: 'Fed Cook Speech' }], koreanize)[0]
            .speaker;

    it('제외 패턴은 별칭·문맥·발언 단서가 모두 맞아도 거른다', () => {
        const summaryKo = '트럼프 미디어 주식 매각이 승인됐다고 말했어요.';
        expect(
            isRemarkAbout(
                speaker('trump'),
                remarkNewsRow(1, {
                    titleEn: 'Trump says stock sale approved',
                    summaryKo: summaryKo.replace('트럼프 미디어', '트럼프'),
                })
            )
        ).toBe(true);
        expect(
            isRemarkAbout(
                speaker('trump'),
                remarkNewsRow(2, {
                    titleEn: 'Trump Media says stock sale approved',
                    summaryKo,
                })
            )
        ).toBe(false);
    });

    it('제목 허용 인물이 아니어도 문맥어가 글에 없으면 거른다', () => {
        expect(
            isRemarkAbout(
                bessent(),
                remarkNewsRow(1, {
                    titleEn: 'Bessent says growth is steady',
                    summaryKo: null,
                })
            )
        ).toBe(false);
        expect(
            isRemarkAbout(
                bessent(),
                remarkNewsRow(2, {
                    titleEn: 'Treasury Secretary Bessent says growth is steady',
                    summaryKo: null,
                })
            )
        ).toBe(true);
    });

    it('흔한 성이어도 문맥어가 없는 인물이면 문맥을 보지 않고 발언 단서로 판정한다', () => {
        expect(
            isRemarkAbout(
                { ...cook(), context: null },
                remarkNewsRow(1, {
                    titleEn: 'Fed Lisa Cook warns on rates',
                    summaryKo: null,
                })
            )
        ).toBe(true);
    });

    it('문맥어가 없는 제목 허용 인물은 요약에 별칭이 없으면 거른다', () => {
        expect(
            isRemarkAbout(
                { ...speaker('trump'), context: null },
                remarkNewsRow(1, {
                    titleEn: 'Trump says tariffs on China will rise',
                    summaryKo: '다른 이야기를 전하는 요약이에요.',
                })
            )
        ).toBe(false);
    });

    it('흔한 성이 아닌 연준 인사는 성만으로 찾고 문맥어는 요약에만 있어도 되며 따옴표도 발언 단서다', () => {
        const goolsbee = fedTargets('Fed Goolsbee Speech')[0].speaker;

        expect(
            isRemarkAbout(
                goolsbee,
                remarkNewsRow(1, {
                    titleEn: 'Goolsbee says rates can fall',
                    summaryKo: '연준 이사의 발언이에요.',
                })
            )
        ).toBe(true);
        expect(
            isRemarkAbout(
                goolsbee,
                remarkNewsRow(2, {
                    titleEn: 'Fed Goolsbee: "rates"',
                    summaryKo: null,
                })
            )
        ).toBe(true);
    });

    it('연준 이사 월러는 조사가 한 글자 붙어도 이름이다', () => {
        expect(
            isRemarkAbout(
                fedTargets('Fed Waller Speech')[0].speaker,
                remarkNewsRow(1, {
                    titleEn: 'x',
                    titleKo: '연준 이사 월러는 금리를 말했다',
                    summaryKo: null,
                })
            )
        ).toBe(true);
    });

    it('한 글자 성(바)은 뒤에 한글이 바로 붙으면 낱말이 달라 이름이 아니다', () => {
        expect(
            isRemarkAbout(
                fedTargets('Fed Barr Speech')[0].speaker,
                remarkNewsRow(1, {
                    titleEn: 'x',
                    titleKo: '연준 이사 바로 금리를 말했다',
                    summaryKo: null,
                })
            )
        ).toBe(false);
    });
});

describe('matchRemarkRows', () => {
    const targets = () => fedTargets('Fed Waller Speech');
    const waller = (index: number, publishedAt: string) =>
        remarkNewsRow(index, {
            publishedAt,
            titleEn: `Fed Waller says rates can fall #${index}`,
        });

    it('창 경계는 양끝을 포함하고 밖의 기사는 뺀다', () => {
        const rows = [
            waller(1, '2026-12-09T04:59:59.999Z'),
            waller(2, '2026-12-09T05:00:00.000Z'),
            waller(3, '2026-12-10T01:00:00.000Z'),
            waller(4, '2026-12-10T01:00:00.001Z'),
        ];

        const [match] = matchRemarkRows(targets(), rows, WINDOW);

        expect(match.rows.map(row => row.url)).toEqual([
            'https://example.com/news/3',
            'https://example.com/news/2',
        ]);
    });

    it('인물당 최신순 3건까지만, 같은 URL은 한 번만 센다', () => {
        const rows = [
            waller(1, '2026-12-09T10:00:00Z'),
            waller(2, '2026-12-09T11:00:00Z'),
            waller(3, '2026-12-09T12:00:00Z'),
            waller(4, '2026-12-09T13:00:00Z'),
            { ...waller(5, '2026-12-09T14:00:00Z'), url: waller(4, '').url },
        ];

        const [match] = matchRemarkRows(targets(), rows, WINDOW);

        expect(match.rows.map(row => row.id.slice(-1))).toEqual([
            '5',
            '3',
            '2',
        ]);
    });

    it('매체를 알 수 없는 기사(네이버 뉴스 그대로, 도메인 이름)는 쓰지 않는다', () => {
        const rows = [
            {
                ...waller(1, '2026-12-09T10:00:00Z'),
                source: 'Naver News',
                url: 'https://n.news.naver.com/article/1',
            },
            {
                ...waller(2, '2026-12-09T10:00:00Z'),
                source: 'Naver News',
                url: 'https://www.unknown-outlet.example.kr/a/2',
            },
        ];

        expect(matchRemarkRows(targets(), rows, WINDOW)).toEqual([]);
    });

    it('네이버 뉴스가 아닌 기사는 매체 이름이 도메인 꼴이어도 쓴다', () => {
        const row = {
            ...waller(1, '2026-12-09T10:00:00Z'),
            source: 'example.co.kr',
            url: 'https://www.example.co.kr/a/1',
        };

        expect(matchRemarkRows(targets(), [row], WINDOW)).toHaveLength(1);
    });

    it('알려진 한국 매체 도메인은 이름으로 귀속한다(위키트리)', () => {
        const row = {
            ...waller(1, '2026-12-09T10:00:00Z'),
            source: 'Naver News',
            url: 'https://www.wikitree.co.kr/articles/1',
            summaryKo: '월러 이사가 금리를 말했어요.',
        };

        const result = buildRemarks(
            matchRemarkRows(targets(), [row], WINDOW),
            []
        );

        expect(result.remarks[0].items.map(item => item.outlet)).toEqual([
            '위키트리',
        ]);
    });

    it('요약이 없는 기사는 제목을 요지로 쓰되 요약이 있는 기사를 먼저 놓는다', () => {
        const rows = [
            {
                ...waller(1, '2026-12-09T14:00:00Z'),
                summaryKo: null,
                titleKo: '월러 이사 "금리 인하 가능" 발언',
            },
            {
                ...waller(2, '2026-12-09T10:00:00Z'),
                summaryKo: '월러 이사가 금리를 말했어요.',
            },
        ];

        const result = buildRemarks(
            matchRemarkRows(targets(), rows, WINDOW),
            []
        );

        expect(
            result.remarks[0].items.map(item => [item.sourceId, item.summary])
        ).toEqual([
            ['news-1', '월러 이사가 금리를 말했어요.'],
            ['news-2', '월러 이사 "금리 인하 가능" 발언'],
        ]);
        expect(result.sources.map(item => item.summaryKo)).toEqual([
            '월러 이사가 금리를 말했어요.',
            '월러 이사 "금리 인하 가능" 발언',
        ]);
    });

    it('요약이 발언 내용을 알 수 없다고 한 기사는 뺀다', () => {
        const rows = [
            {
                ...waller(1, '2026-12-09T10:00:00Z'),
                summaryKo:
                    '월러 이사의 발언 관련 내용이 이어지지만 구체적인 코멘트는 알 수 없어요.',
            },
        ];

        expect(matchRemarkRows(targets(), rows, WINDOW)).toEqual([]);
    });
});

describe('buildRemarks', () => {
    const source = (id: string, url: string): MarketArticleSource => ({
        id,
        publisher: 'Reuters',
        url,
        publishedAt: '2026-12-09T10:00:00.000Z',
        titleKo: '기사',
        summaryKo: '요약',
    });
    const target = () => fedTargets('Fed Waller Speech')[0];

    it('이미 있는 기사는 id를 재사용하고 없는 기사는 목록 뒤에 이어 붙인다', () => {
        const existing = remarkNewsRow(1, {
            titleEn: 'Fed Waller says rates can fall',
            url: 'https://example.com/a',
            summaryKo: '월러 이사는 금리를 말했어요.',
        });
        const added = remarkNewsRow(2, {
            titleEn: 'Fed Waller says growth is steady',
            url: 'https://example.com/b',
            summaryKo: '성장이 안정적이라고 했어요.',
            titleKo: null,
        });

        const result = buildRemarks(
            [{ target: target(), rows: [existing, added] }],
            [source('news-1', 'https://example.com/a')]
        );

        expect(result.remarks).toEqual([
            {
                speaker: '월러',
                role: '연준 인사',
                event: 'Fed Waller Speech',
                items: [
                    {
                        summary: '월러 이사는 금리를 말했어요.',
                        outlet: 'Reuters',
                        sourceId: 'news-1',
                        publishedAt: '2026-12-09T15:00:00.000Z',
                    },
                    {
                        summary: '성장이 안정적이라고 했어요.',
                        outlet: 'Reuters',
                        sourceId: 'news-2',
                        publishedAt: '2026-12-09T15:00:00.000Z',
                    },
                ],
            },
        ]);
        expect(result.sources.map(item => [item.id, item.titleKo])).toEqual([
            ['news-1', '기사'],
            ['news-2', 'Fed Waller says growth is steady'],
        ]);
    });

    it('새로 붙는 기사는 상한까지만이고 목록에 있는 기사는 세지 않는다', () => {
        const rows = Array.from({ length: 9 }, (_, index) =>
            remarkNewsRow(index + 1, {
                titleEn: `Fed Waller says rates can fall #${index + 1}`,
                url: `https://example.com/cap/${index + 1}`,
                summaryKo: `월러 요지 ${index + 1}`,
            })
        );

        const result = buildRemarks(
            [{ target: target(), rows }],
            [source('news-1', 'https://example.com/cap/1')]
        );

        // 기존 1건 + 새로 붙는 6건.
        expect(result.sources).toHaveLength(7);
        expect(result.remarks[0].items.map(item => item.sourceId)).toEqual([
            'news-1',
            'news-2',
            'news-3',
            'news-4',
            'news-5',
            'news-6',
            'news-7',
        ]);
    });

    it('같은 기사가 여러 인물에 걸려도 기사 목록에는 한 번만 붙는다', () => {
        const row = remarkNewsRow(1, {
            titleEn: 'Fed Waller and Fed Barr say rates can fall',
            url: 'https://example.com/shared',
            summaryKo: '월러 이사와 바 부의장이 금리를 말했어요.',
        });
        const barr = fedTargets('Fed Barr Speech')[0];

        const result = buildRemarks(
            [
                { target: target(), rows: [row] },
                { target: barr, rows: [row] },
            ],
            []
        );

        expect(result.sources.map(item => item.url)).toEqual([
            'https://example.com/shared',
        ]);
        expect(
            result.remarks.map(remark =>
                remark.items.map(item => item.sourceId)
            )
        ).toEqual([['news-1'], ['news-1']]);
    });

    it('요약이 발언 내용을 알 수 없다고 한 기사만 남은 인물은 발언에서 뺀다', () => {
        const unknown = remarkNewsRow(1, {
            titleEn: 'Fed Waller says rates can fall',
            summaryKo: '월러 이사의 구체적인 발언은 알 수 없어요.',
        });

        const result = buildRemarks(
            [{ target: target(), rows: [unknown] }],
            []
        );

        expect(result.remarks).toEqual([]);
    });
});
