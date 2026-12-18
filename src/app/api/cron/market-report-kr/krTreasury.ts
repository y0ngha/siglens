import type { SnapshotKrTreasury } from '@/entities/market-article/model';
import type {
    EcosKrTreasuryItem,
    EcosObservation,
} from '@/shared/api/ecos/ecosClient';
import type { ExternalResult } from '@/shared/api/externalResult';
import { addUtcIsoDays } from '@/shared/lib/isoDate';

/** 국고채를 찾는 창(세션 날짜 앞으로 며칠). 설·추석 연휴에도 앞 관측 두 개가 들어온다. */
export const KR_TREASURY_LOOKBACK_DAYS = 14;

/** 한 만기의 관측에서 기준일 값과 그 앞 관측 값. */
function pointAt(
    observations: readonly EcosObservation[],
    asOf: string
): { value: number | null; previous: number | null } {
    const current = observations.find(o => o.date === asOf);
    const previous = observations.filter(o => o.date < asOf).at(-1);
    return {
        value: current?.value ?? null,
        previous: previous?.value ?? null,
    };
}

/**
 * 국고채 3년·10년 관측(날짜 오름차순)을 스냅샷 한 건으로 만든다. 기준일은 두 만기 중 세션 날짜 이하의 가장 최근 관측일이다 — 한국은행이
 * 그날 값을 저녁에 올려 장 마감 직후에는 보통 전 거래일이다. 두 만기 모두 그날 값이 없으면 `null`이다. 순수 함수다.
 */
export function toSnapshotKrTreasury(
    year3: readonly EcosObservation[],
    year10: readonly EcosObservation[],
    sessionDate: string
): SnapshotKrTreasury | null {
    const asOf = [...year3, ...year10]
        .map(o => o.date)
        .filter(date => date <= sessionDate)
        .reduce<string | null>(
            (latest, date) =>
                latest === null || date > latest ? date : latest,
            null
        );
    if (asOf === null) return null;
    const three = pointAt(year3, asOf);
    const ten = pointAt(year10, asOf);
    if (three.value === null && ten.value === null) return null;
    return {
        asOf,
        year3: three.value,
        year10: ten.value,
        prevYear3: three.previous,
        prevYear10: ten.previous,
    };
}

export type FetchEcosMarketRate = (
    item: EcosKrTreasuryItem,
    from: string,
    to: string
) => Promise<ExternalResult<readonly EcosObservation[]>>;

/**
 * 세션 날짜까지의 국고채 3년·10년을 읽어 스냅샷으로 만든다. 한쪽 만기만 읽혀도 그 만기로 만든다. 둘 다 실패하면 던진다 — 호출부의
 * `optional`이 `missing`에 `krTreasury`를 적는다(쓸 관측이 없는 것도 실패다, SERVER.md#SA-18).
 */
export async function loadKrTreasury(
    sessionDate: string,
    fetchRate: FetchEcosMarketRate,
    items: { year3: EcosKrTreasuryItem; year10: EcosKrTreasuryItem }
): Promise<SnapshotKrTreasury> {
    const from = addUtcIsoDays(sessionDate, -KR_TREASURY_LOOKBACK_DAYS);
    const [year3, year10] = await Promise.all([
        fetchRate(items.year3, from, sessionDate),
        fetchRate(items.year10, from, sessionDate),
    ]);
    const snapshot = toSnapshotKrTreasury(
        year3.ok ? year3.data : [],
        year10.ok ? year10.data : [],
        sessionDate
    );
    if (snapshot === null) {
        const reasons = [year3, year10]
            .map(result => (result.ok ? 'ok' : result.reason))
            .join('/');
        throw new Error(
            `[market-report-kr] korean treasury unavailable (${reasons})`
        );
    }
    return snapshot;
}
