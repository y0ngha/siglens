import type { MarketArticleRepository } from '@/entities/market-article/api/marketArticleRepository';
import type { SnapshotTreasury } from '@/entities/market-article/model';
import { previousTradingIsoDate } from '@/shared/api/market/usSessionClock';
import { fetchTreasuryGovRowBefore } from '@/shared/api/treasury/treasuryGovClient';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';

/**
 * `date` 바로 앞에 공표된 국채 값. 글을 쓸 때와 아침 메일 전에 표를 새로 고칠 때 같이 쓴다.
 *
 * 재무부 표가 먼저다. 주식 달력으로 하루 전을 정하지 않는다 — 콜럼버스데이·재향군인의 날에는 주식은 열고 국채는 쉬어 그날 행이
 * 없다. 표를 못 읽으면 직전 발행 글의 값을 쓰되 그 기준일이 `date`의 바로 앞 거래일일 때만이다 — 표만 나간 날 뒤의 글은 그보다
 * 오래돼 "전일"이 이틀 사흘 전이 됐다(2026-12-14~24 실측 9편 중 3편).
 */
export async function loadPreviousTreasury(
    repository: Pick<MarketArticleRepository, 'findPreviousPublished'>,
    date: string
): Promise<SnapshotTreasury | null> {
    const official = await fetchTreasuryGovRowBefore(date).catch(
        (error: unknown) => {
            console.warn(
                '[market-report] official treasury table unavailable:',
                redactDbErrorForLog(error)
            );
            return null;
        }
    );
    if (official !== null)
        return {
            asOf: official.date,
            year2: official.year2,
            year10: official.year10,
            prevYear2: null,
            prevYear10: null,
            source: 'us-treasury',
        };
    const stored =
        (await repository.findPreviousPublished(date))?.data.treasury ?? null;
    return stored?.asOf === previousTradingIsoDate(date) ? stored : null;
}
