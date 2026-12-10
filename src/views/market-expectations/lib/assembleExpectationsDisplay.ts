import {
    buildExpectationsDisplay,
    weekAgoSubjects,
} from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import type {
    ExpectationsDisplay,
    LatestByFamily,
    WeekAgoInput,
} from '@/entities/market-expectations/lib/displayModel';
import {
    computeFedPath,
    type FedPathView,
    type ZqContractInput,
} from '@/entities/market-expectations/lib/fedPath';
import type { ExpectationFamily } from '@/entities/market-expectations/model';
import { MS_PER_DAY } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { ExpectationsSource } from './expectationsSource';

/** 화면이 읽는 가족. `crypto_derivs`는 표시 출처가 아니라 읽지 않는다. */
const DISPLAYED_FAMILIES: readonly ExpectationFamily[] = [
    'policy_rate',
    'macro_print',
    'price_range',
    'event_odds',
    'bond_implied',
    'positioning',
];
/** 결과 기록을 읽는 건수. 접힌 칸의 "최근 N번"이 이 안에서 센다. */
export const TRACK_RECORD_LIMIT = 24;
const WEEK_DAYS = 7;

/** 한 읽기가 실패해도 페이지 전체를 막지 않는다 — 그 칸만 비운다. */
async function settle<T>(
    label: string,
    read: () => Promise<T>,
    empty: T
): Promise<T> {
    try {
        return await read();
    } catch (error) {
        console.error(
            `[market-expectations] ${label} failed:`,
            redactDbErrorForLog(error)
        );
        return empty;
    }
}

function firstScalar(rows: readonly WeekAgoInput[] | undefined): number | null {
    return rows?.find(row => row.scalar !== null)?.scalar?.value ?? null;
}

/** 1주 전 월물 가격과 FRED 값으로 그때의 금리 경로를 다시 계산한다. 하나라도 못 읽으면 `null`. */
function weekAgoFedPath(
    months: readonly string[],
    weekAgo: Readonly<Record<string, readonly WeekAgoInput[]>>,
    now: Date
): FedPathView | null {
    const contracts = months.flatMap((month): ZqContractInput[] => {
        const price = firstScalar(weekAgo[`zq:${month}`]);
        return price === null ? [] : [{ month, price }];
    });
    return computeFedPath({
        contracts,
        targetLower: firstScalar(weekAgo['fred:DFEDTARL']),
        targetUpper: firstScalar(weekAgo['fred:DFEDTARU']),
        effr: firstScalar(weekAgo['fred:EFFR']),
        now: new Date(now.getTime() - WEEK_DAYS * MS_PER_DAY),
    });
}

/**
 * 저장소에서 읽어 화면 모양(`ExpectationsDisplay`)으로 조립한다. 읽기는 가족별·대상별로 갈라 각자 실패를 흡수한다.
 * 결과가 비어 있으면(`sections` 없음) 호출부가 빈 화면으로 보낸다.
 */
export async function assembleExpectationsDisplay(
    source: ExpectationsSource,
    now: Date
): Promise<ExpectationsDisplay> {
    const [latestEntries, zqRaw, outcomes] = await Promise.all([
        Promise.all(
            DISPLAYED_FAMILIES.map(
                async family =>
                    [
                        family,
                        await settle(
                            `latest ${family}`,
                            () => source.readLatest(family),
                            null
                        ),
                    ] as const
            )
        ),
        settle('zq raw', () => source.readZqRaw(now), null),
        settle(
            'outcomes',
            () => source.listRecentOutcomes(TRACK_RECORD_LIMIT),
            []
        ),
    ]);
    const latest: LatestByFamily = Object.fromEntries(latestEntries);
    const subjects = weekAgoSubjects({ now, latest, zqRaw });
    const weekAgo = await settle(
        'week ago',
        () => source.weekAgoMany(subjects, now),
        {}
    );
    return buildExpectationsDisplay({
        now,
        latest,
        zqRaw,
        weekAgo,
        weekAgoFedPath:
            zqRaw === null
                ? null
                : weekAgoFedPath(
                      zqRaw.contracts.map(contract => contract.month),
                      weekAgo,
                      now
                  ),
        outcomes,
    });
}
