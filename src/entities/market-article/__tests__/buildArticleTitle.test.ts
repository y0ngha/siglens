import { describe, expect, it } from 'vitest';
import { catalogTranslator } from '@/shared/test-utils/catalogTranslator';
import {
    FLAT_CHANGE_THRESHOLD_PCT,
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
                first: futuresSpx(t('up', { pct: '0.30' })),
                second: futuresNdx(t('down', { pct: '0.45' })),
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
