import { describe, expect, it } from 'vitest';
import { MS_PER_DAY } from '@/shared/config/time';
import { getEasternOffsetHours } from '@/shared/lib/eastern';
import {
    lastCompletedEtCloseWithBuffer,
    isSnapshotFresh,
    shouldDeferPrewarmWhileOpen,
    snapshotBoundaryFor,
    snapshotCloseBoundaryFor,
    secondsUntilNextSnapshotBoundary,
    WEEKLY_REFRESH_AGE_MS,
} from '../lib/freshness';
import { hasProseForTab } from '../lib/hasProseForTab';
import { filterWithinMaxAge } from '../lib/snapshotRows';
import type { SeoAnalysisSnapshot } from '../model';

describe('lastCompletedEtCloseWithBuffer', () => {
    it('EDT 평일 21:00 UTC → 같은 날 20:00 UTC 마감', () => {
        expect(
            lastCompletedEtCloseWithBuffer(new Date('2026-07-24T21:00:00Z'))
        ).toEqual(new Date('2026-07-24T20:00:00Z'));
    });
    it('EDT 평일 20:15 UTC (버퍼 미경과) → 전 거래일 마감', () => {
        expect(
            lastCompletedEtCloseWithBuffer(new Date('2026-07-24T20:15:00Z'))
        ).toEqual(new Date('2026-07-23T20:00:00Z'));
    });
    it('토요일 → 금요일 마감', () => {
        expect(
            lastCompletedEtCloseWithBuffer(new Date('2026-07-25T12:00:00Z'))
        ).toEqual(new Date('2026-07-24T20:00:00Z'));
    });
    it('월요일 아침(마감 전) → 금요일 마감', () => {
        expect(
            lastCompletedEtCloseWithBuffer(new Date('2026-07-27T13:00:00Z'))
        ).toEqual(new Date('2026-07-24T20:00:00Z'));
    });
    it('EST 평일 21:15 UTC (버퍼 미경과) → 전 거래일 21:00 UTC 마감', () => {
        expect(
            lastCompletedEtCloseWithBuffer(new Date('2026-01-13T21:15:00Z'))
        ).toEqual(new Date('2026-01-12T21:00:00Z'));
    });
    it('EST 평일 21:35 UTC (버퍼 경과) → 당일 21:00 UTC 마감', () => {
        expect(
            lastCompletedEtCloseWithBuffer(new Date('2026-01-13T21:35:00Z'))
        ).toEqual(new Date('2026-01-13T21:00:00Z'));
    });

    it('마감 정확히 +30분(버퍼 경계) 시점 → 해당 마감을 완료로 본다(>= 경계)', () => {
        // EDT 평일: close=20:00 UTC, buffer=30min → 20:30:00 UTC 정각.
        expect(
            lastCompletedEtCloseWithBuffer(new Date('2026-07-24T20:30:00Z'))
        ).toEqual(new Date('2026-07-24T20:00:00Z'));
    });

    it('DST 전환일(3월 둘째 일요일, spring-forward) 이후 조회해도 직전 평일(금) 마감을 EST 오프셋으로 정확히 계산한다', () => {
        // 2026-03-08(일)이 spring-forward 전환일. getEasternOffsetHours가 그 날짜
        // 자정 기준 EST(-5)를 반환함을 먼저 확인해 ground truth를 확보한다.
        expect(getEasternOffsetHours(new Date('2026-03-08T00:00:00Z'))).toBe(
            -5
        );
        // 일요일 정오에 조회하면 주말(일/토)을 건너뛰고 금요일(3/6) 마감으로 떨어져야 한다.
        expect(
            lastCompletedEtCloseWithBuffer(new Date('2026-03-08T12:00:00Z'))
        ).toEqual(new Date('2026-03-06T21:00:00Z'));
    });

    it('DST 전환일(11월 첫째 일요일, fall-back) 이후 조회해도 직전 평일(금) 마감을 EDT 오프셋으로 정확히 계산한다', () => {
        // 2026-11-01(일)이 fall-back 전환일. 전환은 그 날 06:00 UTC에 일어나므로
        // 자정(00:00 UTC) 기준으로는 아직 EDT(-4) 구간임을 getEasternOffsetHours로 확인한다.
        expect(getEasternOffsetHours(new Date('2026-11-01T00:00:00Z'))).toBe(
            -4
        );
        // 일요일 정오에 조회하면 주말을 건너뛰고 금요일(10/30) 마감으로 떨어져야 한다.
        expect(
            lastCompletedEtCloseWithBuffer(new Date('2026-11-01T12:00:00Z'))
        ).toEqual(new Date('2026-10-30T20:00:00Z'));
    });
});

describe('isSnapshotFresh', () => {
    const boundary = new Date('2026-07-24T20:00:00Z');
    it('경계 이후 생성 → fresh', () => {
        expect(
            isSnapshotFresh(new Date('2026-07-24T20:01:00Z'), boundary)
        ).toBe(true);
    });
    it('경계 정각 → fresh (>= 경계)', () => {
        expect(
            isSnapshotFresh(new Date('2026-07-24T20:00:00Z'), boundary)
        ).toBe(true);
    });
    it('경계 이전 → stale', () => {
        expect(
            isSnapshotFresh(new Date('2026-07-24T19:59:00Z'), boundary)
        ).toBe(false);
    });
    it('undefined → stale', () => {
        expect(isSnapshotFresh(undefined, boundary)).toBe(false);
    });
});

/**
 * NYSE 캘린더 회귀 가드.
 *
 * 휴장일에 경계가 그날 16:00 ET로 롤하면 **전 코퍼스**(심볼×탭 ≈ 1,900유닛)가 한꺼번에
 * stale로 뒤집혀 LLM 재생성이 돈다. 주말은 경계가 금요일에 고정돼 no-op이라 이 결함이
 * 드러나지 않았고, prewarm cron에는 요일 필터가 없어 연 9회 그대로 태워 왔다.
 */
describe('lastCompletedEtCloseWithBuffer — 휴장일/반장', () => {
    it('추수감사절(2026-11-26) 밤에는 경계가 직전 거래일(11/25) 마감에 머문다', () => {
        // 2026-11-27 02:00Z = 11/26 21:00 EST — 정규 마감+30분을 한참 넘긴 시각.
        expect(
            lastCompletedEtCloseWithBuffer(
                new Date('2026-11-27T02:00:00Z')
            ).toISOString()
        ).toBe('2026-11-25T21:00:00.000Z');
    });

    it('반장(2026-11-27)은 13:30 ET에 경계가 롤한다 — 16:30이 아니다', () => {
        // 11/27 18:35Z = 13:35 EST — 반장 마감(13:00)+30분 경과.
        expect(
            lastCompletedEtCloseWithBuffer(
                new Date('2026-11-27T18:35:00Z')
            ).toISOString()
        ).toBe('2026-11-27T18:00:00.000Z');
        // 마감 직후 정착 버퍼 안에서는 아직 직전 거래일(11/25)이다.
        expect(
            lastCompletedEtCloseWithBuffer(
                new Date('2026-11-27T18:10:00Z')
            ).toISOString()
        ).toBe('2026-11-25T21:00:00.000Z');
    });

    it('평일 정규 마감+30분은 종전대로 당일로 롤한다', () => {
        // 2026-11-25(수) 21:35Z = 16:35 EST.
        expect(
            lastCompletedEtCloseWithBuffer(
                new Date('2026-11-25T21:35:00Z')
            ).toISOString()
        ).toBe('2026-11-25T21:00:00.000Z');
    });
});

/**
 * 경계를 시장별로 고르지 않으면 국내 종목이 양쪽으로 다 어긋난다 — 미국 휴장일에는
 * 하루 묵은 스냅샷이 fresh로 통과하고, 한국 공휴일에는 바뀐 것도 없이 전 국내 종목이
 * 재생성된다(현재 KRX 공휴일 캘린더는 없으므로 후자는 주말만 정확히 처리된다).
 */
describe('snapshotCloseBoundaryFor — 시장별 경계', () => {
    it('국내 종목은 KRX 마감(15:30 KST = 06:30 UTC)을 경계로 쓴다', () => {
        // 2026-11-27 01:00Z = 11/27 10:00 KST — KRX 11/26 세션 마감+30분 경과.
        expect(
            snapshotCloseBoundaryFor(
                '005930.KS',
                new Date('2026-11-27T01:00:00Z')
            ).toISOString()
        ).toBe('2026-11-26T06:30:00.000Z');
    });

    it('추수감사절(11/26)에 미국 종목만 되감기고 국내 종목은 당일 마감을 쓴다', () => {
        const now = new Date('2026-11-27T01:00:00Z');
        // 미국: 11/26 휴장 → 11/25 16:00 EST
        expect(snapshotCloseBoundaryFor('AAPL', now).toISOString()).toBe(
            '2026-11-25T21:00:00.000Z'
        );
        // 한국: 11/26 정상 개장
        expect(snapshotCloseBoundaryFor('005930.KS', now).toISOString()).toBe(
            '2026-11-26T06:30:00.000Z'
        );
    });

    // 크립토 경계 = 오늘 00:00Z + 30분(정착 버퍼), 그 전이면 전날 것. ET 마감 경계(~20:00Z)를
    // 빌려 쓰던 시절에는 새 UTC 일봉이 열린 뒤에도 전날 스냅샷이 20시간 fresh로 통과했다.
    it.each([
        // [now, 기대 경계]
        ['2026-10-05T00:29:59Z', '2026-10-04T00:30:00.000Z'], // 버퍼 직전 → 전날 것
        ['2026-10-05T00:30:00Z', '2026-10-05T00:30:00.000Z'], // 버퍼 정확히 → 오늘 것
        ['2026-10-05T09:00:00Z', '2026-10-05T00:30:00.000Z'], // 한낮
        ['2026-10-05T23:59:59Z', '2026-10-05T00:30:00.000Z'], // 자정 직전
        ['2026-10-03T12:00:00Z', '2026-10-03T00:30:00.000Z'], // 토요일 — 주말에도 롤한다
        ['2026-10-04T12:00:00Z', '2026-10-04T00:30:00.000Z'], // 일요일
        ['2026-10-05T12:00:00Z', '2026-10-05T00:30:00.000Z'], // 월요일
    ])('크립토 now=%s → 경계 %s', (now, expected) => {
        expect(
            snapshotCloseBoundaryFor('BTCUSD', new Date(now)).toISOString()
        ).toBe(expected);
    });

    it('크립토 경계는 ET 마감 경계와 다르다(일봉 마감 기준)', () => {
        const now = new Date('2026-11-27T01:00:00Z');
        expect(snapshotCloseBoundaryFor('BTCUSD', now).getTime()).not.toBe(
            lastCompletedEtCloseWithBuffer(now).getTime()
        );
    });

    it('크립토 스냅샷은 UTC 자정+30분 이후에 만들어졌을 때만 fresh다', () => {
        const now = new Date('2026-10-05T09:00:00Z');
        const boundary = snapshotCloseBoundaryFor('BTCUSD', now);
        expect(
            isSnapshotFresh(new Date('2026-10-04T21:00:00Z'), boundary)
        ).toBe(false);
        expect(
            isSnapshotFresh(new Date('2026-10-05T00:31:00Z'), boundary)
        ).toBe(true);
    });
});

describe('secondsUntilNextSnapshotBoundary', () => {
    it('크립토: 다음 00:30Z까지', () => {
        expect(
            secondsUntilNextSnapshotBoundary(
                'BTCUSD',
                new Date('2026-10-05T09:00:00Z')
            )
        ).toBe(15.5 * 3600);
        expect(
            secondsUntilNextSnapshotBoundary(
                'BTCUSD',
                new Date('2026-10-05T00:10:00Z')
            )
        ).toBe(20 * 60);
    });

    it('미국 주식: 다음 거래일 마감 + 버퍼까지(주말을 건넌다)', () => {
        // 금요일 2026-10-02 21:00Z(마감 후) → 다음 롤은 월요일 10-05 20:30Z
        const seconds = secondsUntilNextSnapshotBoundary(
            'AAPL',
            new Date('2026-10-02T21:00:00Z')
        );
        expect(seconds).toBe(
            (Date.parse('2026-10-05T20:30:00Z') -
                Date.parse('2026-10-02T21:00:00Z')) /
                1000
        );
    });
});

/**
 * `snapshotBoundaryFor`의 주 2회 앵커(fundamental/financials/congress) — "가장 최근
 * 수요일 또는 토요일 00:00 UTC". 앵커 자체는 export 안 된 내부 헬퍼라 이 exported
 * 진입점을 통해서만 검증한다. 2026-09-13(일)~09-20(일) 한 주 전체를 훑어 7개 UTC
 * 요일 전부를 고정한다(요일 룩업 테이블 오프바이원을 잡는 유일한 방법).
 */
describe('snapshotBoundaryFor — 주 2회 앵커(slow-refresh 탭)', () => {
    it.each([
        ['2026-09-13T12:00:00Z', '2026-09-12T00:00:00.000Z'], // 일 → 전 토요일
        ['2026-09-14T12:00:00Z', '2026-09-12T00:00:00.000Z'], // 월 → 전 토요일
        ['2026-09-15T12:00:00Z', '2026-09-12T00:00:00.000Z'], // 화 → 전 토요일
        ['2026-09-16T12:00:00Z', '2026-09-16T00:00:00.000Z'], // 수 → 당일
        ['2026-09-17T12:00:00Z', '2026-09-16T00:00:00.000Z'], // 목 → 전 수요일
        ['2026-09-18T12:00:00Z', '2026-09-16T00:00:00.000Z'], // 금 → 전 수요일
        ['2026-09-19T12:00:00Z', '2026-09-19T00:00:00.000Z'], // 토 → 당일
        ['2026-09-20T12:00:00Z', '2026-09-19T00:00:00.000Z'], // 일 → 전 토요일
    ])('now=%s → anchor=%s', (now, expected) => {
        expect(
            snapshotBoundaryFor(
                'AAPL',
                'fundamental',
                new Date(now)
            ).toISOString()
        ).toBe(expected);
    });

    /**
     * 앵커는 `setUTCDate`에 음수가 될 수 있는 값을 넘겨 달·해를 거슬러 올라간다.
     * 네이티브 `Date`의 정상 동작이지만, `DAYS_BACK_TO_ANCHOR` 표가 틀리면 그 오류가
     * 가장 먼저 드러나는 곳이 여기다 — 위 7요일 케이스는 한 주 안에 갇혀 있어
     * 이 축을 못 본다.
     */
    it.each([
        // 화요일 2026-12-01 → 전 토요일 2026-11-28 (달 경계)
        ['2026-12-01T12:00:00Z', '2026-11-28T00:00:00.000Z'],
        // 금요일 2027-01-01 → 전 수요일 2026-12-30 (해 경계)
        ['2027-01-01T12:00:00Z', '2026-12-30T00:00:00.000Z'],
        // 화요일 2027-03-02 → 전 토요일 2027-02-27 (28일짜리 2월을 거슬러 올라간다)
        ['2027-03-02T12:00:00Z', '2027-02-27T00:00:00.000Z'],
    ])('달/해 경계를 넘어간다: now=%s → anchor=%s', (now, expected) => {
        expect(
            snapshotBoundaryFor(
                'AAPL',
                'fundamental',
                new Date(now)
            ).toISOString()
        ).toBe(expected);
    });

    it('수요일 00:00:00.000 UTC 정각이면 그 시점 자신이 앵커다', () => {
        expect(
            snapshotBoundaryFor(
                'AAPL',
                'financials',
                new Date('2026-09-16T00:00:00.000Z')
            ).toISOString()
        ).toBe('2026-09-16T00:00:00.000Z');
    });

    it('slow-refresh 탭(fundamental/financials/congress) 셋 다 같은 앵커를 쓴다', () => {
        const now = new Date('2026-09-17T05:00:00Z');
        const expected = snapshotBoundaryFor(
            'AAPL',
            'fundamental',
            now
        ).getTime();
        expect(snapshotBoundaryFor('AAPL', 'financials', now).getTime()).toBe(
            expected
        );
        expect(snapshotBoundaryFor('AAPL', 'congress', now).getTime()).toBe(
            expected
        );
    });

    it.each(['technical', 'overall', 'news', 'options'] as const)(
        '%s 탭은 시장 마감 경계(snapshotCloseBoundaryFor)로 위임한다',
        tab => {
            const now = new Date('2026-09-17T05:00:00Z');
            expect(snapshotBoundaryFor('AAPL', tab, now).getTime()).toBe(
                snapshotCloseBoundaryFor('AAPL', now).getTime()
            );
        }
    );
});

describe('snapshotBoundaryFor — cadence 인자(weekly)', () => {
    it.each(['AAPL', '005930.KS', 'BTCUSD'])(
        '%s의 뉴스는 weekly면 시장·요일과 무관하게 5일 전이 경계다',
        symbol => {
            expect(
                snapshotBoundaryFor(
                    symbol,
                    'news',
                    new Date('2026-09-17T05:00:00.000Z'),
                    'weekly'
                ).toISOString()
            ).toBe('2026-09-12T05:00:00.000Z');
        }
    );

    it('weekly 행은 정확히 5일까지 fresh이고 그보다 1ms라도 오래되면 stale이다', () => {
        const now = new Date('2026-09-17T05:00:00.000Z');
        const boundary = snapshotBoundaryFor('AAPL', 'news', now, 'weekly');
        const agedMs = (ms: number) => new Date(now.getTime() - ms);

        expect(isSnapshotFresh(agedMs(5 * MS_PER_DAY), boundary)).toBe(true);
        expect(isSnapshotFresh(agedMs(5 * MS_PER_DAY + 1), boundary)).toBe(
            false
        );
    });

    it.each(['technical', 'news'] as const)(
        '%s 탭은 cadence를 생략하거나 session이면 시장 마감 경계다',
        tab => {
            const now = new Date('2026-09-17T05:00:00Z');
            const close = snapshotCloseBoundaryFor('AAPL', now).getTime();
            expect(snapshotBoundaryFor('AAPL', tab, now).getTime()).toBe(close);
            expect(
                snapshotBoundaryFor('AAPL', tab, now, 'session').getTime()
            ).toBe(close);
        }
    );

    it('slow-refresh 탭은 cadence와 무관하게 앵커를 쓴다', () => {
        const now = new Date('2026-09-17T05:00:00Z');
        for (const cadence of ['session', 'weekly'] as const) {
            expect(
                snapshotBoundaryFor(
                    'AAPL',
                    'fundamental',
                    now,
                    cadence
                ).toISOString()
            ).toBe('2026-09-16T00:00:00.000Z');
        }
    });
});

/**
 * 주 1회 주기가 색인을 흔들지 않는다는 계약. 페이지와 사이트맵은 같은 신선도 상한(`filterWithinMaxAge`와 같은
 * `SNAPSHOT_MAX_AGE_MS`)과 같은 산문 판정(`hasProseForTab`)으로 뉴스 탭을 색인 대상으로 본다.
 */
describe('weekly 주기와 뉴스 탭 색인 조건', () => {
    const NOW = new Date('2026-09-17T05:00:00.000Z');
    const newsRowAged = (ageMs: number): SeoAnalysisSnapshot => {
        const at = new Date(NOW.getTime() - ageMs);
        return {
            symbol: 'AAPL',
            tab: 'news',
            locale: 'ko',
            content: { currentDriverKo: '뉴스 동인 문단입니다.' },
            plain: null,
            model: 'm',
            generatedAt: at,
            firstGeneratedAt: at,
            updatedAt: at,
        };
    };

    it('갱신 차례가 된 행도 이틀 동안은 색인 조건을 그대로 만족한다', () => {
        const due = newsRowAged(WEEKLY_REFRESH_AGE_MS + 2 * MS_PER_DAY);
        const boundary = snapshotBoundaryFor('AAPL', 'news', NOW, 'weekly');

        expect(isSnapshotFresh(due.generatedAt, boundary)).toBe(false);
        const served = filterWithinMaxAge([due], NOW.getTime());
        expect(served).toEqual([due]);
        expect(hasProseForTab('news', served[0]?.content)).toBe(true);
    });
});

/**
 * prewarm 창(20:30~03:59 UTC)의 뒤쪽 4시간은 KRX 장중(09:00~12:59 KST)이다.
 * 그 틱에 걸린 국내 종목은 **형성 중인 일봉으로 만든 서술**이 스냅샷에 굳어 다음
 * 마감까지 봇에게 나간다. 회전 오프셋이 epoch에서 나오므로 어느 종목이 걸릴지는
 * 밤마다 달라진다 — 즉 대략 절반의 밤에 일어난다.
 */
describe('shouldDeferPrewarmWhileOpen', () => {
    it('KRX 장중에는 국내 종목을 미룬다', () => {
        // 2026-11-26 02:00Z = 11:00 KST — 정규장 한복판.
        expect(
            shouldDeferPrewarmWhileOpen(
                '005930.KS',
                new Date('2026-11-26T02:00:00Z')
            )
        ).toBe(true);
    });

    it('KRX 마감 후에는 미루지 않는다', () => {
        // 2026-11-26 08:00Z = 17:00 KST — 15:30 마감 이후.
        expect(
            shouldDeferPrewarmWhileOpen(
                '005930.KS',
                new Date('2026-11-26T08:00:00Z')
            )
        ).toBe(false);
    });

    it('KRX 장중 시각에 미국 종목은 영향받지 않는다 — 그 시각 NYSE는 닫혀 있다', () => {
        expect(
            shouldDeferPrewarmWhileOpen(
                'AAPL',
                new Date('2026-11-26T02:00:00Z')
            )
        ).toBe(false);
    });

    it('NYSE 장중이면 미국 종목도 미룬다 — 게이트가 미국에만 없는 게 아니다', () => {
        // 2026-11-25 16:00Z = 11:00 EST.
        expect(
            shouldDeferPrewarmWhileOpen(
                'AAPL',
                new Date('2026-11-25T16:00:00Z')
            )
        ).toBe(true);
    });

    /**
     * 이 케이스가 이 describe에서 유일하게 **판별력 있는** 크립토 단언이다.
     *
     * cron이 UTC 고정이라 EST 기간(11~3월)에는 창 시작 20:30 UTC가 NYSE 마감
     * (21:00 UTC)보다 이르다. 그 30분은 미국 주식이 장중인 시각이므로, 세션 스펙을
     * KR/US 2분기로 해석하면 크립토가 미국 주식으로 분류돼 **매일 밤 조용히 배치에서
     * 빠진다**. 장이 닫힌 시각으로 테스트하면 잘못된 구현도 통과한다.
     */
    it('[회귀] EST 창 시작(NYSE 장중)에도 크립토는 미루지 않는다', () => {
        // 2026-01-13(화) 20:45Z = 15:45 EST — 정규장 마감 15분 전, prewarm 창 안.
        const duringWindowAndNyseOpen = new Date('2026-01-13T20:45:00Z');
        expect(
            shouldDeferPrewarmWhileOpen('AAPL', duringWindowAndNyseOpen)
        ).toBe(true);
        expect(
            shouldDeferPrewarmWhileOpen('BTCUSD', duringWindowAndNyseOpen)
        ).toBe(false);
    });

    it('크립토는 KRX 장중에도 미루지 않는다', () => {
        expect(
            shouldDeferPrewarmWhileOpen(
                'BTCUSD',
                new Date('2026-11-26T02:00:00Z')
            )
        ).toBe(false);
    });
});
