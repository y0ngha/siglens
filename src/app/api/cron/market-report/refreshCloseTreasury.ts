import type { FreshTreasuryRates } from '@/entities/economy/api/treasuryRatesCache';
import type { MarketArticleRepository } from '@/entities/market-article/api/marketArticleRepository';
import type {
    MarketArticleRecord,
    SnapshotTreasury,
    UsCloseSnapshot,
} from '@/entities/market-article/model';
import { treasuryOf } from './collectUsCloseSnapshot';

/**
 * 07:00 KST 아침 메일 전에 장 마감 글의 국채 표만 한 번 새로 고치는 데 쓰는 바깥 세계. 실제 구현은 `createMailAlertDeps.ts`,
 * 테스트는 가짜다.
 */
export interface RefreshTreasuryDeps {
    repository: Pick<MarketArticleRepository, 'updateCloseData'>;
    /** 기준일이 `minDate`보다 앞선 캐시를 건너뛰고 읽은 금리(`getFreshTreasuryRates(now, minDate)`). 못 읽으면 `null`. */
    getTreasury(now: Date, minDate: string): Promise<FreshTreasuryRates | null>;
    /** `date` 바로 앞에 공표된 금리(`previousTreasury.ts`). 모르면 `null`이고 그때는 변화를 싣지 않는다. */
    loadPreviousTreasury(date: string): Promise<SnapshotTreasury | null>;
    /** 글 읽기 캐시 태그(허브 + 그 날짜) 무효화. */
    revalidate(sessionDate: string): void;
}

export type RefreshTreasuryOutcome =
    /** 새 금리를 글에 썼다. */
    | 'refreshed'
    /** 글의 국채 기준일이 이미 세션 날짜에 닿아 있다(이미 갱신했거나 처음부터 맞았다). */
    | 'current'
    /** 공급자가 아직 더 새로운 값을 내지 않았다(또는 읽지 못했다). 다음 슬롯이 다시 본다. */
    | 'waiting'
    /** 다른 실행이 먼저 같은 글을 바꿨다. */
    | 'raced'
    /** 글을 쓸 때 국채가 없었다(`missing`에 `treasury`). 그 글은 건드리지 않는다. */
    | 'unavailable';

export interface RefreshTreasuryResult {
    outcome: RefreshTreasuryOutcome;
    /** 갱신된 글(`refreshed`일 때만 새 값, 나머지는 받은 글 그대로). */
    article: MarketArticleRecord;
}

/**
 * 장 마감 글의 국채 표 스냅샷(`data.treasury`)만 한 번 새로 고친다. 재무부 당일 금리는 미국 저녁에 올라와서, 마감 40분 뒤에 만든
 * 글에는 전 거래일 값이 실려 있을 수 있다(spec §3-4). **서술은 다시 쓰지 않는다**: `narrative`·검증·상태는 그대로고 표의 국채 줄과
 * `missing`의 `treasury`만 바뀐다(서술이 숫자를 말한 적이 없는 항목이다).
 *
 * 멱등이다: 글의 국채 기준일이 이미 세션 날짜에 닿았으면 아무것도 읽지 않고 끝나고(`current`), 쓸 때는 읽은 기준일이 그대로일
 * 때만 쓴다(`updateCloseData`). 07시 슬롯과 08시 최종 슬롯이 둘 다 불러도 한 번만 바뀐다. 쓰고 나면 글 태그를 무효화한다.
 *
 * **쓸 때 국채가 없던 글(`data.treasury === null`)은 건드리지 않는다**(`unavailable`). 글 생성 프롬프트(core `marketWrapPrompt`)는
 * `missing`에 이름이 있는 항목에 대해 "없다고 쓰지 말고 그 주제를 빼되, 독자에게 중요할 때만 못 불러왔다고 적는다"고 정한다. 서술이
 * 국채를 "못 불러왔다"고 적었을 수 있어, 표만 채우고 `missing`에서 `treasury`를 빼면 서술과 표가 어긋난다. 서술을 다시 쓰지 않는
 * 이 갱신은 값이 있던 글의 전 거래일 값을 올리는 데만 쓴다.
 *
 * 공급자가 더 새로운 값을 아직 내지 않았거나 읽기가 던지면 글을 건드리지 않는다(`waiting`, 던지는 오류는 호출부가 삼킨다).
 */
export async function refreshCloseTreasury(
    deps: RefreshTreasuryDeps,
    article: MarketArticleRecord,
    now: Date
): Promise<RefreshTreasuryResult> {
    const { sessionDate } = article;
    const stored = article.data.treasury;
    if (stored === null) return { outcome: 'unavailable', article };
    if (stored.asOf >= sessionDate) {
        return { outcome: 'current', article };
    }
    const fresh = await deps.getTreasury(now, sessionDate);
    if (fresh === null || fresh.treasury.date <= stored.asOf) {
        return { outcome: 'waiting', article };
    }
    // 전일 값은 글에 있던 값이 아니라 새 기준일 바로 앞에 공표된 값이다. 공급자가 이틀 늦을 수 있어(FMP 실측) 글의 값이 바로
    // 앞 행이라는 보장이 없다.
    const previous = await deps.loadPreviousTreasury(fresh.treasury.date);
    const data: UsCloseSnapshot = {
        ...article.data,
        treasury: treasuryOf(fresh, previous),
    };
    const written = await deps.repository.updateCloseData(
        { slug: article.slug },
        stored.asOf,
        data
    );
    if (!written) return { outcome: 'raced', article };
    deps.revalidate(sessionDate);
    return { outcome: 'refreshed', article: { ...article, data } };
}
