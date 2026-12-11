import {
    buildExpectationsDisplay,
    weekAgoSubjects,
} from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import type {
    ExpectationsDisplay,
    ExpectationsDisplayInput,
    LatestByFamily,
    WeekAgoInput,
} from '@/entities/market-expectations/lib/displayModel';
import {
    computeFedPath,
    type FedPathView,
    type ZqContractInput,
} from '@/entities/market-expectations/lib/fedPath';
import type { ExpectationFamily } from '@/entities/market-expectations/model';
import { CRYPTO_DERIVS_PUBLIC_DISPLAY } from '@/shared/config/marketExpectations';
import { MS_PER_DAY } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { ExpectationsSource } from './expectationsSource';

/** 화면이 읽는 가족. */
const BASE_FAMILIES: readonly ExpectationFamily[] = [
    'policy_rate',
    'macro_print',
    'price_range',
    'event_odds',
    'bond_implied',
    'positioning',
];

/** 코인 파생은 공개 표시가 켜졌을 때만 읽는다(꺼져 있으면 값이 화면 근처에도 오지 않는다). */
const displayedFamilies = (
    showCrypto: boolean
): readonly ExpectationFamily[] =>
    showCrypto ? [...BASE_FAMILIES, 'crypto_derivs'] : BASE_FAMILIES;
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

/** 읽을 가족 목록을 바꾸는 선택지. 화면은 기본(표시 가족)을 읽고, 시그렌즈 AI 도구는 코인 파생(`crypto_derivs`)의 비표시 출처까지 읽는다. */
interface ReadInputOptions {
    readonly families?: readonly ExpectationFamily[];
    /** 코인 파생 구역을 낼지. 생략하면 `CRYPTO_DERIVS_PUBLIC_DISPLAY`. */
    readonly showCryptoDerivs?: boolean;
    /**
     * 경제 캘린더 예상치를 함께 읽을지. 화면은 물가·고용 행 옆에 예상치를 붙이려고 읽는다. 시그렌즈 AI 도구는 컨센서스
     * 비교를 위해 캘린더를 따로 읽으므로 켜지 않는다(같은 읽기를 두 번 하지 않는다).
     */
    readonly withCalendar?: boolean;
    /** 표시 대상 밖의 1주 전 값을 더 읽어야 할 대상(코인 파생 등). */
    readonly extraWeekAgoSubjects?: (
        latest: LatestByFamily
    ) => readonly string[];
}

/**
 * 저장소에서 읽어 `buildExpectationsDisplay`의 입력으로 만든다. 읽기는 가족별·대상별로 갈라 각자 실패를 흡수한다.
 * 화면과 시그렌즈 AI 도구가 같은 읽기를 쓴다 — 읽기 규칙이 둘로 갈라지지 않게 여기 한 곳에 둔다.
 */
export async function readExpectationsInput(
    source: ExpectationsSource,
    now: Date,
    options: ReadInputOptions = {}
): Promise<ExpectationsDisplayInput> {
    const showCrypto = options.showCryptoDerivs ?? CRYPTO_DERIVS_PUBLIC_DISPLAY;
    const families = options.families ?? displayedFamilies(showCrypto);
    const [latestEntries, zqRaw, outcomes, calendar] = await Promise.all([
        Promise.all(
            families.map(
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
        options.withCalendar === true && source.readCalendarEstimates
            ? settle(
                  'calendar',
                  () =>
                      source.readCalendarEstimates?.(now) ??
                      Promise.resolve([]),
                  []
              )
            : Promise.resolve([]),
    ]);
    const latest: LatestByFamily = Object.fromEntries(latestEntries);
    const subjects = [
        ...new Set([
            ...weekAgoSubjects({
                now,
                latest,
                zqRaw,
                showCryptoDerivs: showCrypto,
            }),
            ...(options.extraWeekAgoSubjects?.(latest) ?? []),
        ]),
    ];
    const weekAgo = await settle(
        'week ago',
        () => source.weekAgoMany(subjects, now),
        {}
    );
    return {
        now,
        showCryptoDerivs: showCrypto,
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
        calendar,
    };
}

/**
 * 저장소에서 읽어 화면 모양(`ExpectationsDisplay`)으로 조립한다.
 * 결과가 비어 있으면(`sections` 없음) 호출부가 빈 화면으로 보낸다.
 */
export async function assembleExpectationsDisplay(
    source: ExpectationsSource,
    now: Date
): Promise<ExpectationsDisplay> {
    return buildExpectationsDisplay(
        await readExpectationsInput(source, now, { withCalendar: true })
    );
}
