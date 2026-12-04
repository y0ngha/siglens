import 'server-only';
import {
    DrizzleEmailReportExclusionRepository,
    DrizzleEmailReportSymbolPrefRepository,
} from '@/entities/email-report/api';
import {
    reportCandidateSymbols,
    selectReportSymbols,
} from '@/entities/email-report/lib/selectReportSymbols';
import { DrizzlePortfolioRepository } from '@/entities/portfolio/api';
import { DrizzleWatchlistRepository } from '@/entities/watchlist/api';
import type { ReportSymbolsPreviewData } from '@/features/email-report-settings/ui/ReportSymbolsPreview';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';

/**
 * 미리보기 데이터 — 배치와 **같은** `selectReportSymbols`에 같은 입력(보유·관심종목, 뺀 종목, 종목별 보기)을 넘겨 고른다. 조회 실패는 `null`로
 * degrade해 설정 폼은 그대로 두고 미리보기만 안내로 바꾼다(SA-4: 로그 후 degrade). 종목별 보기는 지금 담길 수 있는
 * 종목의 것만 읽고, 목록에서 사라진 종목의 옛 선택은 이때 지운다(`findActiveByUser`).
 */
export async function loadReportPreview(
    userId: string
): Promise<ReportSymbolsPreviewData | null> {
    try {
        const { db } = getDatabaseClient();
        const snapshotAt = new Date();
        const [holdings, watchlist, excluded] = await Promise.all([
            new DrizzlePortfolioRepository(db).findByUser(userId),
            new DrizzleWatchlistRepository(db).findByUser(userId),
            new DrizzleEmailReportExclusionRepository(db).findExcludedSymbols(
                userId
            ),
        ]);
        const prefs = await new DrizzleEmailReportSymbolPrefRepository(
            db
        ).findActiveByUser(
            userId,
            reportCandidateSymbols({ holdings, watchlist, excluded }),
            snapshotAt
        );
        const names = new Map(
            [...watchlist, ...holdings]
                .filter(row => row.companyName != null)
                .map(row => [row.symbol, row.companyName] as const)
        );
        const selection = selectReportSymbols({
            holdings,
            watchlist,
            excluded,
            prefs,
        });
        const chip = (symbol: string) => ({
            symbol,
            name: names.get(symbol) ?? null,
        });
        return {
            full: selection.full.map(chip),
            brief: selection.brief.map(chip),
            excluded: selection.excluded.map(chip),
            staleExcluded: selection.staleExcluded.map(chip),
        };
    } catch (error) {
        console.error(
            '[email-report] preview load failed',
            redactDbErrorForLog(error)
        );
        return null;
    }
}
