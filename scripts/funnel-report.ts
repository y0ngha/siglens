/**
 * 가입 퍼널 리포트 — 표 여덟 개.
 *  1. 게이트·넛지별 게이트 클릭·노출·CTA 클릭·클릭률·그 게이트를 lastGate로 가진 가입 수
 *  2. 가입 방식 × lastGate 분포
 *  3. 가입 주별 D7·D30 재방문율(가입일 +7·+30 이후 7일 창)
 *  4. 하루 무료 공개 미터 — 노출 상태별 방문자와 이후 전환 창(`METER_CONVERSION_WINDOW_DAYS`) 안 가입 전환
 *  5. 브라우저 재방문 — 방문 이력 구간값(`visitor_days.return_window`)으로 센 사이트별 D1·D7·D30(회원 포함)
 *  6. 공유 — 공유 링크 생성·열람 이벤트(`share_created`·`share_opened`)를 분석 종류별로
 *  7. 분석 결과 노출 — `analysis_seen` 건수·방문자, 같은 기간 종목 조회수 합계와 그 비율(아하 도달률), 휴대폰·데스크톱 방문자
 *  8. 화면 이동 클릭 — `path_clicked`를 이동 종류(`path`)별로
 *
 * 실행: `yarn funnel:report --from 2026-10-01 --to 2026-10-31` (KST, 양끝 포함)
 * 운영 DB는 `yarn db:tunnel`로 터널을 연 뒤 **읽기 전용 URL**로 — `scripts/metrics.ts`와
 * 같은 관례. 읽기만 하므로 원격 쓰기 가드(`guardRemoteWrite`)는 부르지 않는다.
 * 대시보드 UI는 범위 밖이다.
 */
import {
    DrizzleFunnelEventRepository,
    METER_CONVERSION_WINDOW_DAYS,
} from '@/entities/funnel/api';
import { DrizzleVisitorRepository } from '@/entities/visitor/api';
import { SYMBOL_VIEW_RETENTION_DAYS } from '@/shared/config/symbolViews';
import { endDatabaseClient, getDatabaseClient } from '@/shared/db/client';
import { kstDateKey } from '@/shared/lib/etTimeUtils';
import {
    buildGateTable,
    cohortMaturity,
    formatRate,
    kstRangeBounds,
    parseReportArgs,
    predatesSymbolViewRetention,
    renderTable,
} from './lib/funnelReport';
import { returnRateRows } from './lib/visitReport';

const UNSETTLED = '미확정';

const n = (value: number): string => value.toLocaleString('ko-KR');

async function main(): Promise<void> {
    const today = kstDateKey(new Date());
    const range = parseReportArgs(process.argv.slice(2));
    const { from, toExclusive } = kstRangeBounds(range);
    const { db } = getDatabaseClient();
    const repo = new DrizzleFunnelEventRepository(db);
    const visitorRepo = new DrizzleVisitorRepository(db);

    const [
        counts,
        breakdown,
        cohorts,
        meterCohort,
        returns,
        shares,
        seen,
        pathClicks,
    ] = await Promise.all([
        repo.countByKeyAndEvent(from, toExclusive),
        repo.signupBreakdown(from, toExclusive),
        repo.signupCohortRetention(from, toExclusive),
        repo.meterCohort(from, toExclusive),
        visitorRepo.returnWindowCounts(range.from, range.to),
        repo.shareEventCounts(from, toExclusive),
        repo.analysisSeenSummary(from, toExclusive),
        repo.pathClickCounts(from, toExclusive),
    ]);

    console.log(`가입 퍼널 ${range.from} ~ ${range.to} (KST)`);
    console.log('');
    console.log('1. 게이트·넛지별');
    console.log(
        renderTable(
            [
                '키',
                '게이트 클릭',
                '노출',
                'CTA 클릭',
                'CTA 클릭률',
                '가입(lastGate)',
            ],
            buildGateTable(counts).map(row => [
                row.key,
                n(row.gateClicks),
                n(row.shown),
                n(row.ctaClicks),
                formatRate(row.ctaClicks, row.shown),
                n(row.signups),
            ])
        )
    );

    console.log('');
    console.log('2. 가입 방식 × lastGate');
    console.log(
        renderTable(
            ['방식', 'lastGate', '가입'],
            breakdown.map(row => [
                row.method,
                row.lastGate ?? '(없음)',
                n(row.count),
            ])
        )
    );

    console.log('');
    console.log('3. 가입 주별 재방문 (주 시작 = 월요일 KST)');
    console.log(
        renderTable(
            ['가입 주', '가입', 'D7', 'D7율', 'D30', 'D30율'],
            cohorts.map(row => {
                const maturity = cohortMaturity(row.week, today);
                return [
                    row.week,
                    n(row.signups),
                    maturity.d7 ? n(row.d7) : UNSETTLED,
                    maturity.d7 ? formatRate(row.d7, row.signups) : UNSETTLED,
                    maturity.d30 ? n(row.d30) : UNSETTLED,
                    maturity.d30 ? formatRate(row.d30, row.signups) : UNSETTLED,
                ];
            })
        )
    );
    console.log(
        `(${UNSETTLED}: 그 주 마지막 가입자의 D7 창(+13일)·D30 창(+36일)이 아직 닫히지 않았다)`
    );

    console.log('');
    console.log(
        `4. 하루 무료 공개 미터 (노출 뒤 ${METER_CONVERSION_WINDOW_DAYS}일 안 가입)`
    );
    console.log(
        renderTable(
            ['노출 상태', '방문자', '가입', '전환율'],
            meterCohort.map(row => [
                row.state,
                n(row.visitors),
                n(row.signups),
                formatRate(row.signups, row.visitors),
            ])
        )
    );
    console.log(
        `(같은 기간 안에서 revealed와 exhausted를 비교한다. 최근 ${METER_CONVERSION_WINDOW_DAYS}일 안의 노출은 아직 전환 창이 닫히지 않았다)`
    );

    console.log('');
    console.log('5. 브라우저 재방문 (방문 이력 구간값, 회원 포함, 사이트별)');
    console.log(
        renderTable(
            ['사이트', '새 방문', 'D1', 'D1율', 'D7', 'D7율', 'D30', 'D30율'],
            returnRateRows(returns, range, today).map(row => [
                row.site,
                row.newVisitors,
                row.d1,
                row.d1Rate,
                row.d7,
                row.d7Rate,
                row.d30,
                row.d30Rate,
            ])
        )
    );
    console.log(
        `(새 방문 = 구간에서 처음 온 브라우저. D1은 정확하고 D7·D30은 첫 방문 뒤 7~13일, 30~36일 창의 첫 방문을 창 중앙값만큼 옮긴 날짜로 센 추정치라 코호트 경계에 ±3일 오차가 있다. ${UNSETTLED}: 구간의 마지막 날 기준 창이 아직 닫히지 않았다. 사파리는 7일 미방문 시 이력이 지워져 D30은 하한이고, 시크릿 창은 늘 새 방문이며, 호스트별 이력이라 사이트는 첫 진입 기준이다)`
    );

    console.log('');
    console.log('6. 공유');
    console.log(
        renderTable(
            ['이벤트', '분석 종류', '건수', '방문자'],
            [...shares]
                .sort(
                    (a, b) =>
                        a.event.localeCompare(b.event) ||
                        (a.shareKind ?? '').localeCompare(b.shareKind ?? '')
                )
                .map(row => [
                    row.event,
                    row.shareKind ?? '(없음)',
                    n(row.count),
                    n(row.visitors),
                ])
        )
    );

    console.log('');
    console.log('7. 분석 결과 노출 (방침 v19 시행 뒤부터 쌓인다)');
    if (predatesSymbolViewRetention(range, today))
        console.log(
            `주의: 이 구간에는 종목 조회수 보관 기간(${SYMBOL_VIEW_RETENTION_DAYS}일)보다 먼 날이 들어 있어 아하 도달률이 실제보다 높게 나온다.`
        );
    console.log(
        renderTable(
            [
                '노출',
                '방문자',
                '종목 조회수',
                '아하 도달률',
                '휴대폰 방문자',
                '데스크톱 방문자',
                '기기 모름',
            ],
            [
                [
                    n(seen.seen),
                    n(seen.visitors),
                    n(seen.symbolViews),
                    formatRate(seen.seen, seen.symbolViews),
                    n(seen.mobileVisitors),
                    n(seen.desktopVisitors),
                    n(seen.unknownVisitors),
                ],
            ]
        )
    );
    console.log(
        `(아하 도달률 = 노출 ÷ 종목 조회수. 둘 다 종목, 날짜(KST), 브라우저마다 한 번이고 첫 조작 뒤에만 센다. 조작 없이 나간 방문은 양쪽에서 빠진다. 종목 조회수는 ${SYMBOL_VIEW_RETENTION_DAYS}일만 보관하므로 그보다 먼 구간은 분모가 비어 비율이 부푼다. 기기는 같은 날 방문 기록의 User-Agent로 가르며 태블릿은 데스크톱에 든다)`
    );

    console.log('');
    console.log('8. 화면 이동 클릭 (방침 v19 시행 뒤부터 쌓인다)');
    console.log(
        renderTable(
            ['이동', '건수', '방문자'],
            [...pathClicks]
                .sort((a, b) => (a.path ?? '').localeCompare(b.path ?? ''))
                .map(row => [
                    row.path ?? '(없음)',
                    n(row.count),
                    n(row.visitors),
                ])
        )
    );
}

if (require.main === module) {
    main()
        .catch(err => {
            console.error('[funnel-report] failed:', err);
            process.exitCode = 1;
        })
        // 풀을 닫지 않으면 유휴 소켓(idle_timeout 20s)이 프로세스를 그만큼 붙잡는다.
        .finally(() => endDatabaseClient());
}
