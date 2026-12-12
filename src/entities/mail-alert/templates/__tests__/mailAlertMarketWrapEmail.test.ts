import {
    FIXTURE_ACTIVE_ISSUES,
    buildUsCloseSnapshotV3,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import { LOCALES } from '@/shared/i18n/locales';
import { escapeHtml } from '@/shared/lib/escapeHtml';
import { catalogTranslator } from '@/shared/test-utils/catalogTranslator';
import { MESSAGE_CATALOGS } from '@/shared/test-utils/messageCatalogs';
import {
    dataOnlyArticle,
    nextSessionCalendarRow,
    publishedArticle,
    snapshotWithSchedule,
} from '../../__tests__/fixtures/marketWrapArticle';
import { MAIL_ALERT_UTM_CAMPAIGN } from '../../lib/mailAlertLinks';
import { buildMarketWrapMailItem } from '../../lib/marketWrapMailItem';
import type { MailAlertPlan } from '../../lib/planMailAlertItems';
import type { MailAlertMarketWrapItem } from '../../model';
import {
    buildMailAlertEmail,
    MAIL_ALERT_EMAIL_MAX_HTML_BYTES,
} from '../mailAlertEmail';
import type { BuildMailAlertEmailInput } from '../mailAlertEmailTypes';

const tKo = catalogTranslator('entities.mail-alert.email', 'ko');
const SITE = 'https://siglens.io';
const ID = '3f0c8e3e-6b9a-4e4d-9d3a-1a2b3c4d5e6f';
const ARTICLE_URL = `${SITE}/market/daily/us/2026-12-09?utm_source=email&utm_medium=email&utm_campaign=${MAIL_ALERT_UTM_CAMPAIGN}`;

function plan(
    marketWrap: readonly MailAlertMarketWrapItem[],
    extra: Partial<MailAlertPlan['sections']> = {},
    itemKeys: readonly string[] = marketWrap.map(
        item => `market_wrap:${item.market}:${item.sessionDate}`
    )
): MailAlertPlan {
    return {
        sections: {
            marketWrap,
            priceAlerts: [],
            voidedPriceAlerts: [],
            fearGreed: [],
            symbolFearGreed: [],
            mine: [],
            hubs: [],
            ...extra,
        },
        itemKeys,
        overflowKeys: [],
        suppressedCount: 0,
    };
}

function input(
    marketPlan: MailAlertPlan,
    overrides: Partial<BuildMailAlertEmailInput> = {}
): BuildMailAlertEmailInput {
    return {
        to: 'user@example.com',
        locale: 'ko',
        alertDate: '2026-12-10',
        plan: marketPlan,
        siteUrl: SITE,
        manageUrl: `${SITE}/email-report/alerts?s=${ID}&sig=manage`,
        unsubscribePageUrl: `${SITE}/email-report/alerts?s=${ID}&sig=manage#unsubscribe`,
        unsubscribeApiUrl: `${SITE}/api/mail-alert/unsubscribe?s=${ID}&sig=unsub`,
        disclaimer: '투자 참고용이에요.',
        idempotencyKey: `mail-alert/${ID}/2026-12-10`,
        t: tKo,
        signalLabel: () => null,
        symbolNames: new Map(),
        ...overrides,
    };
}

const SCHEDULE = snapshotWithSchedule([
    nextSessionCalendarRow(),
    nextSessionCalendarRow({
        date: '2026-12-10T19:00:00.000Z',
        event: 'FOMC Minutes',
        nameKo: '연준 의사록',
        impact: 'High',
    }),
]);

describe('아침 시장 요약 섹션', () => {
    it('발행된 글: 제목은 글 링크, 요약, 표, 일정, 글 전체 보기 링크 순으로 싣는다', () => {
        const message = buildMailAlertEmail(
            input(
                plan([buildMarketWrapMailItem(publishedArticle({}, SCHEDULE))])
            )
        );

        // 평문 본문은 한 줄씩 그대로 고정한다: 순서와 문구, 숫자 서식이 바뀌면 여기서 깨진다.
        const block = message.text.slice(
            message.text.indexOf('[미국 증시 마감 요약]'),
            message.text.indexOf('---')
        );
        expect(block).toBe(
            [
                '[미국 증시 마감 요약]',
                '미국장 12월 9일 마감 기준',
                '12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승',
                '9일 미국 증시는 대형주가 보합권에서 마감했고 소형주가 상대적으로 강했어요. 근원 물가 발표 이후에도 지수 변동은 크지 않았어요.',
                '- S&P 500 6,071.17 (+0.03%)',
                '- 나스닥 19,902.81 (+0.16%)',
                '- 다우 44,123.4 (-0.21%)',
                '- 러셀 2000 2,343.57 (+0.78%)',
                '- VIX 14.63 (-1.29%)',
                '- 미국 10년물 금리 4.38%',
                '- 금 $4,021.30 (+0.62%)',
                '다음 거래일 일정(한국 시간)',
                '- 12월 10일 22:30 신규 실업수당 청구 건수',
                '- 12월 11일 04:00 연준 의사록',
                `글 전체 보기: ${ARTICLE_URL}`,
                '',
                '',
            ].join('\n')
        );
    });

    it('HTML: 제목과 글 전체 보기가 글 주소(UTM 포함, 한국어 경로)로 링크되고 표 값이 들어 있다', () => {
        const { html } = buildMailAlertEmail(
            input(
                plan([buildMarketWrapMailItem(publishedArticle({}, SCHEDULE))])
            )
        );

        const links = [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
        expect(
            links.filter(href => href === escapeHtml(ARTICLE_URL))
        ).toHaveLength(2);
        expect(html).toContain('<h2');
        expect(html).toContain('미국 증시 마감 요약');
        expect(html).toContain('S&amp;P 500');
        expect(html).toContain('6,071.17');
        expect(html).toContain('4.38%');
        expect(html).toContain('+0.03%');
        expect(html).toContain('-0.21%');
    });

    it('표만 있는 글(data_only)은 요약 대신 "표만 실었어요"를 쓰고 표는 그대로 싣는다', () => {
        const message = buildMailAlertEmail(
            input(plan([buildMarketWrapMailItem(dataOnlyArticle())]))
        );

        expect(message.text).toContain('오늘은 표만 실었어요.');
        expect(message.text).not.toContain('대형주가 보합권');
        expect(message.text).toContain('- S&P 500 6,071.17 (+0.03%)');
        expect(message.html).toContain('오늘은 표만 실었어요.');
    });

    it('요약의 줄바꿈은 HTML에서 <br />로, 평문에서 줄바꿈으로 살린다', () => {
        const article = publishedArticle();
        const item: MailAlertMarketWrapItem = {
            ...buildMarketWrapMailItem(article),
            summary: '첫 문장이에요.\n둘째 문장이에요.\n\n셋째 문장이에요.',
        };
        const message = buildMailAlertEmail(input(plan([item])));

        expect(message.html).toContain(
            '첫 문장이에요.<br />둘째 문장이에요.<br /><br />셋째 문장이에요.'
        );
        expect(message.text).toContain(
            '첫 문장이에요.\n둘째 문장이에요.\n\n셋째 문장이에요.\n- S&P 500'
        );
    });

    it('줄바꿈이 있는 요약도 글 저장 형태(DB 행) 그대로 거치면 살아 있다', () => {
        const base = publishedArticle();
        const withBreaks = publishedArticle({
            summary: '9일 미국 증시는 보합이었어요.\n소형주가 강했어요.',
            narrative: {
                summary: '9일 미국 증시는 보합이었어요.\n소형주가 강했어요.',
                paragraphs: base.narrative?.paragraphs ?? [],
            },
        });
        const message = buildMailAlertEmail(
            input(plan([buildMarketWrapMailItem(withBreaks)]))
        );

        expect(message.html).toContain(
            '9일 미국 증시는 보합이었어요.<br />소형주가 강했어요.'
        );
    });

    it('외부에서 온 값(제목, 요약, 일정 이름)은 이스케이프한다', () => {
        const item: MailAlertMarketWrapItem = {
            ...buildMarketWrapMailItem(publishedArticle({}, SCHEDULE)),
            title: '<img src=x onerror=alert(1)>',
            summary: '<script>alert(1)</script>\n"따옴표" & 앰퍼샌드',
            nextSession: [
                {
                    kstDate: '2026-12-10',
                    timeKst: '22:30',
                    label: '<b>일정</b>',
                },
            ],
        };
        const { html } = buildMailAlertEmail(input(plan([item])));

        expect(html).not.toContain('<script>');
        expect(html).not.toContain('<img src=x');
        expect(html).not.toContain('<b>일정</b>');
        expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
        expect(html).toContain('&amp; 앰퍼샌드');
    });

    it('일정에는 보내는 날과 같은 날이어도 날짜를 항상 붙인다', () => {
        const item = buildMarketWrapMailItem(
            publishedArticle(
                {},
                snapshotWithSchedule([
                    nextSessionCalendarRow(),
                    nextSessionCalendarRow({
                        date: '2026-12-10T15:30:00.000Z',
                        nameKo: '자정 넘긴 발표',
                    }),
                ])
            )
        );
        const { text } = buildMailAlertEmail(input(plan([item])));

        expect(text).toContain('- 12월 10일 22:30 신규 실업수당 청구 건수');
        expect(text).toContain('- 12월 11일 00:30 자정 넘긴 발표');
    });

    it('일정이 없으면 일정 머리말도 싣지 않고, 값이 없는 줄은 표에서 빠진다', () => {
        const item: MailAlertMarketWrapItem = {
            ...buildMarketWrapMailItem(publishedArticle()),
            rows: [{ key: 'spx', value: 6071.17, changePct: 0 }],
        };
        const message = buildMailAlertEmail(input(plan([item])));

        expect(message.text).not.toContain('다음 거래일 일정');
        expect(message.text).toContain('- S&P 500 6,071.17 (0.00%)');
        expect(message.text).not.toContain('- 나스닥');
    });

    it('표가 비어도 요약과 링크는 나간다', () => {
        const item: MailAlertMarketWrapItem = {
            ...buildMarketWrapMailItem(publishedArticle()),
            rows: [],
        };
        const message = buildMailAlertEmail(input(plan([item])));

        expect(message.html).not.toContain('<table');
        expect(message.text).toContain('글 전체 보기:');
    });

    it('다른 섹션보다 앞에 온다(가격대 알림, 공포 탐욕, 담은 종목 앞)', () => {
        const item = buildMarketWrapMailItem(publishedArticle());
        const message = buildMailAlertEmail(
            input(
                plan(
                    [item],
                    {
                        fearGreed: [
                            {
                                kind: 'fear_greed',
                                market: 'us',
                                zone: 'EXTREME_FEAR',
                                date: '2026-12-09',
                                score: 21.4,
                            },
                        ],
                        mine: [
                            {
                                kind: 'signal',
                                section: 'mine',
                                market: 'us',
                                symbol: 'AAPL',
                                name: null,
                                signalType: 'golden_cross',
                                sessionDate: '2026-12-09',
                                changePercent: 1.2,
                            },
                        ],
                    },
                    [
                        'market_wrap:us:2026-12-09',
                        'f:us:EXTREME_FEAR',
                        's:us:AAPL:golden_cross',
                    ]
                )
            )
        );

        const order = [
            '[미국 증시 마감 요약]',
            '[공포 탐욕 지수]',
            '[담은 종목에서 달라진 점]',
        ].map(heading => message.text.indexOf(heading));
        expect(order.every(index => index >= 0)).toBe(true);
        expect(order).toEqual(order.toSorted((a, b) => a - b));
    });

    it('제목: 시장 요약만 실리면 요약 제목, 다른 항목이 함께 실리면 그 항목 수만 센다', () => {
        const item = buildMarketWrapMailItem(publishedArticle());

        // 보낸 날(12월 10일)이 아니라 글이 마감한 세션 날짜(12월 9일)를 적는다.
        expect(buildMailAlertEmail(input(plan([item]))).subject).toBe(
            '[시그렌즈] 12월 9일 미국 증시 마감 요약'
        );
        expect(
            buildMailAlertEmail(
                input(plan([item], {}, ['market_wrap:us:2026-12-09', 'a', 'b']))
            ).subject
        ).toBe('[시그렌즈] 12월 10일 새로 잡힌 변화가 2건 있어요');
    });

    it('시장 요약만 실린 메일의 머리말은 "새로 잡힌 변화"가 아니다', () => {
        const item = buildMarketWrapMailItem(publishedArticle());

        const only = buildMailAlertEmail(input(plan([item])));
        expect(only.text.split('\n')[0]).toBe('간밤 미국 증시');
        expect(only.text).not.toContain('새로 잡힌 변화');

        const mixed = buildMailAlertEmail(
            input(plan([item], {}, ['market_wrap:us:2026-12-09', 'a']))
        );
        expect(mixed.text.split('\n')[0]).toBe('새로 잡힌 변화');
    });

    it('푸터 사유 문장은 "신청한 이메일로 보내는 메일"이고 이전의 이중 높임("신청하셔서")이 없다', () => {
        const item = buildMarketWrapMailItem(publishedArticle());
        const message = buildMailAlertEmail(input(plan([item])));

        expect(message.text).toContain(
            '알림 메일을 신청한 이메일로 보내는 메일이에요.'
        );
        expect(message.html).toContain(
            '알림 메일을 신청한 이메일로 보내는 메일이에요.'
        );
        expect(message.text).not.toContain('신청하셔서');
    });

    it('요약이 없는 메일의 제목은 이전과 같다(항목 수 그대로)', () => {
        expect(
            buildMailAlertEmail(input(plan([], {}, ['a', 'b', 'c']))).subject
        ).toBe('[시그렌즈] 12월 10일 새로 잡힌 변화가 3건 있어요');
    });

    it('투자 권유나 예측 표현이 없다: 문구는 마감 사실의 서술만 한다', () => {
        const message = buildMailAlertEmail(
            input(
                plan([buildMarketWrapMailItem(publishedArticle({}, SCHEDULE))])
            )
        );
        const copy = message.text.slice(
            message.text.indexOf('[미국 증시 마감 요약]'),
            message.text.indexOf('---')
        );

        expect(copy).not.toMatch(/매수|매도|추천|유망|전망|오를 것|내릴 것/);
    });

    it('크기: 가장 긴 요약(글 서술 상한)과 일정 5줄을 실어도 HTML 상한 안이다', () => {
        const base = buildMarketWrapMailItem(publishedArticle({}, SCHEDULE));
        const item: MailAlertMarketWrapItem = {
            ...base,
            summary: Array.from(
                { length: 40 },
                (_, i) =>
                    `${i + 1}번째 줄이에요. ${'시장 이야기를 길게 적어요. '.repeat(8)}`
            ).join('\n'),
            nextSession: Array.from({ length: 5 }, (_, i) => ({
                kstDate: '2026-12-10',
                timeKst: `2${i}:30`,
                label: `일정 ${i} ${'이름이 긴 지표 '.repeat(6)}`,
            })),
        };
        const { html } = buildMailAlertEmail(input(plan([item])));

        expect(Buffer.byteLength(html)).toBeLessThan(
            MAIL_ALERT_EMAIL_MAX_HTML_BYTES
        );
    });

    it('시장 요약 한 통의 HTML은 실제 글 크기에서 상한의 일부분만 쓴다', () => {
        const { html } = buildMailAlertEmail(
            input(
                plan([buildMarketWrapMailItem(publishedArticle({}, SCHEDULE))])
            )
        );

        expect(Buffer.byteLength(html)).toBeLessThan(
            MAIL_ALERT_EMAIL_MAX_HTML_BYTES / 10
        );
    });
});

describe('아침 시장 요약 문구 카탈로그', () => {
    const KEYS = [
        'sectionMarketWrap',
        'marketWrapTableOnly',
        'marketWrapRowSpx',
        'marketWrapRowNasdaq',
        'marketWrapRowDow',
        'marketWrapRowRussell',
        'marketWrapRowVix',
        'marketWrapRowUs10y',
        'marketWrapRowGold',
        'marketWrapSchedule',
        'marketWrapScheduleLine',
        'marketWrapScheduleDay',
        'marketWrapIssueLine',
        'marketWrapReadMore',
        'subjectMarketWrap',
        'headingMarketWrap',
        'introMarketWrap',
        'introMarketWrapWithExpectation',
    ] as const;

    it.each(LOCALES)(
        '%s: 모든 키가 있고 자리표시자가 한국어와 같다',
        locale => {
            const entry = (
                key: string,
                catalog: (typeof MESSAGE_CATALOGS)[typeof locale]
            ): string => {
                const email = (
                    catalog as unknown as {
                        entities: {
                            'mail-alert': { email: Record<string, string> };
                        };
                    }
                ).entities['mail-alert'].email;
                return email[key] ?? '';
            };
            const placeholders = (text: string) =>
                [...text.matchAll(/\{(v\d)[^}]*\}/g)].map(m => m[1]).toSorted();

            KEYS.forEach(key => {
                const value = entry(key, MESSAGE_CATALOGS[locale]);
                expect(value, `${locale}.${key}`).not.toBe('');
                expect(placeholders(value), `${locale}.${key}`).toEqual(
                    placeholders(entry(key, MESSAGE_CATALOGS.ko))
                );
            });
        }
    );
});

describe('아침 시장 요약: 시장 기대 한 줄', () => {
    const EXPECTATIONS_URL = `${SITE}/market/expectations?utm_source=email&utm_medium=email&utm_campaign=${MAIL_ALERT_UTM_CAMPAIGN}`;
    const withExpectation = (item: Partial<MailAlertMarketWrapItem>) => ({
        ...buildMarketWrapMailItem(
            publishedArticle({}, buildUsCloseSnapshotV3())
        ),
        ...item,
    });

    it('데이터가 있으면 표 뒤에 한 줄과 링크를 싣는다(금리 선물은 출처만 밝힌다)', () => {
        const message = buildMailAlertEmail(input(plan([withExpectation({})])));

        expect(message.text).toContain(
            `다음 FOMC 동결 확률 80% (금리 선물): ${EXPECTATIONS_URL}`
        );
        expect(message.html).toContain(
            `<a href="${escapeHtml(EXPECTATIONS_URL)}" style="color:`
        );
        expect(message.html).toContain('다음 FOMC 동결 확률 80% (금리 선물)');
        const lines = message.text.split('\n');
        const tableEnd = lines.findIndex(line => line.startsWith('- 금 '));
        const expectationAt = lines.findIndex(line =>
            line.startsWith('다음 FOMC')
        );
        expect(expectationAt).toBe(tableEnd + 1);
    });

    it('예측시장 줄은 "예측시장 참가자 전망"으로 밝히고 반영이라 말하지 않는다', () => {
        const message = buildMailAlertEmail(
            input(
                plan([
                    withExpectation({
                        expectation: {
                            steps: -1,
                            over: false,
                            pct: 65,
                            sourceKind: 'prediction_market',
                        },
                    }),
                ])
            )
        );

        expect(message.text).toContain(
            '다음 FOMC 25bp 인하 확률 65% (예측시장 참가자 전망)'
        );
        expect(message.text).not.toContain('반영');
        expect(message.html).not.toContain('반영');
    });

    it.each([
        [{ steps: 2, over: true }, '50bp 이상 인상'],
        [{ steps: 1, over: false }, '25bp 인상'],
        [{ steps: -2, over: true }, '50bp 이상 인하'],
    ])('결과 이름 %j → %s', (outcome, label) => {
        const message = buildMailAlertEmail(
            input(
                plan([
                    withExpectation({
                        expectation: {
                            ...outcome,
                            pct: 10,
                            sourceKind: 'futures',
                        },
                    }),
                ])
            )
        );

        expect(message.text).toContain(
            `다음 FOMC ${label} 확률 10% (금리 선물)`
        );
    });

    it('머리 문장은 본문에 있는 것만 말한다: 표와 시장 기대가 함께 있을 때만 "지수와 시장 기대"', () => {
        const full = buildMailAlertEmail(input(plan([withExpectation({})])));
        const noExpectation = buildMailAlertEmail(
            input(plan([withExpectation({ expectation: null })]))
        );
        const noTable = buildMailAlertEmail(
            input(plan([withExpectation({ rows: [] })]))
        );

        expect(full.text).toContain(
            '마감한 미국 증시의 지수와 시장 기대를 모았어요.'
        );
        for (const message of [full, noExpectation, noTable]) {
            expect(message.text).not.toContain('다음 일정');
            expect(message.html).not.toContain('다음 일정');
        }
        for (const message of [noExpectation, noTable]) {
            expect(message.text).toContain('마감한 미국 증시를 정리했어요.');
            expect(message.text).not.toContain('시장 기대를 모았어요');
        }
    });

    it('데이터가 없으면 줄도 링크도 없다(v1 글, 못 모은 글)', () => {
        const none = buildMailAlertEmail(
            input(
                plan([
                    buildMarketWrapMailItem(
                        publishedArticle(
                            {},
                            buildUsCloseSnapshotV3({
                                expectations: null,
                                missing: ['expectations'],
                            })
                        )
                    ),
                ])
            )
        );
        const v1 = buildMailAlertEmail(
            input(plan([buildMarketWrapMailItem(publishedArticle())]))
        );

        for (const message of [none, v1]) {
            expect(message.text).not.toContain('FOMC');
            expect(message.html).not.toContain('/market/expectations');
        }
    });

    it.each(LOCALES)(
        '%s 카탈로그에서 줄을 만든다(자리표시자가 남지 않는다)',
        locale => {
            const t = catalogTranslator('entities.mail-alert.email', locale);
            const message = buildMailAlertEmail(
                input(plan([withExpectation({})]), { locale, t })
            );

            expect(message.text).toContain('80');
            expect(message.text).not.toMatch(/\{v\d\}/);
            expect(message.html).not.toMatch(/\{v\d\}/);
        }
    );
});

describe('아침 시장 요약: 주요 이슈 줄', () => {
    const issueUrl = (slug: string) =>
        `${SITE}/market/issues/${slug}?utm_source=email&utm_medium=email&utm_campaign=${MAIL_ALERT_UTM_CAMPAIGN}`;
    const withIssues = () =>
        buildMarketWrapMailItem(
            publishedArticle(
                {},
                buildUsCloseSnapshotV3({ activeIssues: FIXTURE_ACTIVE_ISSUES })
            )
        );

    it('이슈마다 "주요 이슈: 제목" 한 줄(최대 2줄)을 이슈 페이지 링크와 함께 싣는다', () => {
        const message = buildMailAlertEmail(input(plan([withIssues()])));

        const [first, second, third] = FIXTURE_ACTIVE_ISSUES;
        expect(message.text).toContain(
            `주요 이슈: ${first.title}: ${issueUrl(first.slug)}`
        );
        expect(message.text).toContain(
            `주요 이슈: ${second.title}: ${issueUrl(second.slug)}`
        );
        expect(message.text).not.toContain(third.slug);
        expect(message.html).toContain(
            `<a href="${escapeHtml(issueUrl(first.slug))}" style="color:`
        );
        expect(message.html).toContain(`주요 이슈: ${first.title}`);
        expect(message.html).not.toContain(third.slug);
    });

    it('시장 기대 줄 뒤, 글 링크 앞에 놓인다', () => {
        const message = buildMailAlertEmail(input(plan([withIssues()])));

        const lines = message.text.split('\n');
        const at = (prefix: string) =>
            lines.findIndex(line => line.startsWith(prefix));
        expect(at('주요 이슈')).toBeGreaterThan(at('다음 FOMC'));
        expect(at('주요 이슈')).toBeLessThan(at('글 전체 보기'));
    });

    it('이슈가 없으면 줄도 링크도 없다', () => {
        const message = buildMailAlertEmail(
            input(
                plan([
                    buildMarketWrapMailItem(
                        publishedArticle({}, buildUsCloseSnapshotV3())
                    ),
                ])
            )
        );

        expect(message.text).not.toContain('주요 이슈');
        expect(message.html).not.toContain('/market/issues/');
    });

    it.each(LOCALES)(
        '%s 카탈로그에서 줄을 만든다(자리표시자가 남지 않는다)',
        locale => {
            const t = catalogTranslator('entities.mail-alert.email', locale);
            const message = buildMailAlertEmail(
                input(plan([withIssues()]), { locale, t })
            );

            expect(message.text).toContain(FIXTURE_ACTIVE_ISSUES[0].title);
            expect(message.text).not.toMatch(/\{v\d\}/);
            expect(message.html).not.toMatch(/\{v\d\}/);
        }
    );
});

describe('아침 시장 요약: 간밤 실적·발언 블록', () => {
    const outcomes = () =>
        buildMarketWrapMailItem(
            publishedArticle(
                {},
                buildUsCloseSnapshotV3({
                    todayEarnings: [
                        {
                            symbol: 'ORCL',
                            nameKo: '오라클',
                            timing: 'amc',
                            epsActual: 1.23,
                            epsEstimated: 1.1,
                            revenueActual: 12_300_000_000,
                            revenueEstimated: 12_000_000_000,
                            reaction: {
                                session: 'after-hours',
                                changePct: 3.2,
                            },
                        },
                    ],
                    remarks: [
                        {
                            speaker: '월러',
                            role: '연준 인사',
                            event: null,
                            items: [
                                {
                                    summary:
                                        '월러 이사는 금리 인하를 서두를 필요는 없다고 했어요. 둘째 문장이에요.',
                                    outlet: 'Reuters',
                                    sourceId: 'news-1',
                                },
                            ],
                        },
                    ],
                })
            )
        );

    it('요약 다음, 표와 일정 앞에 헤딩과 줄을 싣는다(텍스트 파트 포함)', () => {
        const message = buildMailAlertEmail(input(plan([outcomes()]), {}));

        const lines = message.text.split('\n');
        const at = (prefix: string) =>
            lines.findIndex(line => line.startsWith(prefix));
        expect(lines).toContain('간밤 실적');
        expect(lines).toContain(
            '- 오라클 (ORCL): 장후 발표, 주당순이익 1.23달러(예상 1.10달러), 매출 123억 달러(예상 120억 달러), 시간외 +3.20%'
        );
        expect(lines).toContain('간밤 발언');
        // 인물 줄 아래에 `<매체>: <요약>`으로 싣는다(`월러: 월러 …`로 이름이 겹쳐 반복되지 않는다).
        expect(lines[lines.indexOf('간밤 발언') + 1]).toBe('월러');
        expect(lines).toContain(
            '- Reuters: 월러 이사는 금리 인하를 서두를 필요는 없다고 했어요.'
        );
        expect(at('간밤 실적')).toBeLessThan(at('간밤 발언'));
        expect(at('간밤 발언')).toBeLessThan(at('- S&P 500'));
        // 블록은 빈 줄로 앞뒤와 갈라져 아래 지수 목록과 이어지지 않는다.
        expect(lines[at('간밤 실적') - 1]).toBe('');
        expect(lines[at('간밤 발언') - 1]).toBe('');
        expect(lines[at('- S&P 500') - 1]).toBe('');
        expect(message.html).toContain('간밤 실적');
        expect(message.html).toContain(
            'Reuters: 월러 이사는 금리 인하를 서두를 필요는 없다고 했어요.'
        );
        expect(message.html.indexOf('간밤 실적')).toBeLessThan(
            message.html.indexOf('S&amp;P 500</td>')
        );
    });

    it('인물 이름은 HTML에 별도 줄로 싣고, 실적 줄에는 인물 줄 없이 헤딩 바로 아래 싣는다', () => {
        const message = buildMailAlertEmail(input(plan([outcomes()]), {}));

        expect(message.html).toContain('>월러</span><br />');
        const lines = message.text.split('\n');
        expect(lines[lines.indexOf('간밤 실적') + 1]).toMatch(/^- 오라클/);
        expect(message.html).not.toMatch(/<span[^>]*><\/span>/);
    });

    it('둘 다 비어 있으면 헤딩도 줄도 없다', () => {
        const message = buildMailAlertEmail(
            input(
                plan([
                    buildMarketWrapMailItem(
                        publishedArticle({}, buildUsCloseSnapshotV3())
                    ),
                ])
            )
        );

        expect(message.text).not.toContain('간밤 실적');
        expect(message.text).not.toContain('간밤 발언');
        expect(message.html).not.toContain('간밤 실적');
    });

    it('실적만 있으면 발언 헤딩은 없다', () => {
        const item = { ...outcomes(), remarks: [] };
        const message = buildMailAlertEmail(input(plan([item])));

        expect(message.text).toContain('간밤 실적');
        expect(message.text).not.toContain('간밤 발언');
    });

    it.each(LOCALES)('%s 카탈로그에서 줄을 만든다', locale => {
        const t = catalogTranslator('entities.mail-alert.email', locale);
        const message = buildMailAlertEmail(
            input(plan([outcomes()]), { locale, t })
        );

        expect(message.text).toContain('오라클 (ORCL)');
        // 머리글은 "간밤 미국 증시" 블록과 같은 시점 표현이다.
        expect(message.text).toContain(
            {
                ko: '간밤 실적',
                en: 'Overnight earnings',
                ja: '昨夜の決算',
                zh: '昨夜财报',
            }[locale]
        );
        expect(message.text).not.toMatch(/\{v\d\}/);
        expect(message.html).not.toMatch(/\{v\d\}/);
    });
});
