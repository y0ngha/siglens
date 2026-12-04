'use server';

import { getTranslations } from 'next-intl/server';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { DrizzlePortfolioRepository } from '@/entities/portfolio/api';
import { DrizzleWatchlistRepository } from '@/entities/watchlist/api';
import { getDatabaseClient } from '@/shared/db/client';
import { logActionError } from '@/shared/lib/logActionError';
import {
    DrizzleEmailReportExclusionRepository,
    DrizzleEmailReportSymbolPrefRepository,
} from '../api';
import { EMAIL_REPORT_MAX_SYMBOLS } from '../lib/emailReportConstants';
import { parseReportSymbolModeInput } from '../lib/parseReportSymbolInput';
import { reportCandidateSymbols } from '../lib/selectReportSymbols';
import type {
    RawReportSymbolModeInput,
    ReportSymbolActionResult,
} from '../model';

/**
 * 정기 리포트에서 종목 하나를 상세로 받을지 요약으로 받을지 저장한다. 보유·관심종목 목록과 제외 목록은 그대로
 * 두고 리포트 선택(`selectReportSymbols`)의 순서만 바뀐다. 직접 고른 상세가 이미 상한이면 저장하지 않고
 * `detail_limit_reached`를 돌려준다. 던지지 않고 결과를 돌려준다(SA-1).
 */
export async function setReportSymbolModeAction(
    input: RawReportSymbolModeInput
): Promise<ReportSymbolActionResult> {
    const t = await getTranslations('entities.email-report.action');

    const user = await getCurrentUser();
    if (user === null) {
        return {
            status: 'error',
            code: 'unauthenticated',
            message: t('unauthenticated'),
        };
    }
    const parsed = parseReportSymbolModeInput(input);
    if (!parsed.ok) {
        return {
            status: 'error',
            code: 'invalid_symbol',
            message: t('invalidSymbol'),
        };
    }

    try {
        const { db } = getDatabaseClient();
        // 목록을 읽기 시작한 시각. 그 뒤에 다른 탭에서 고른 선택은 저장소의 정리가 지우지 않는다.
        const snapshotAt = new Date();
        const [holdings, watchlist, excluded] = await Promise.all([
            new DrizzlePortfolioRepository(db).findByUser(user.id),
            new DrizzleWatchlistRepository(db).findByUser(user.id),
            new DrizzleEmailReportExclusionRepository(db).findExcludedSymbols(
                user.id
            ),
        ]);
        const activeSymbols = reportCandidateSymbols({
            holdings,
            watchlist,
            excluded,
        });
        if (!activeSymbols.includes(parsed.symbol)) {
            return {
                status: 'error',
                code: 'not_in_report',
                message: t('notInReport'),
            };
        }
        const outcome = await new DrizzleEmailReportSymbolPrefRepository(
            db
        ).setMode(user.id, parsed.symbol, parsed.mode, {
            maxDetail: EMAIL_REPORT_MAX_SYMBOLS,
            activeSymbols,
            snapshotAt,
        });
        if (outcome === 'detail_limit_reached') {
            return {
                status: 'error',
                code: 'detail_limit_reached',
                message: t('detailLimitReached', {
                    v0: EMAIL_REPORT_MAX_SYMBOLS,
                }),
            };
        }
        return { status: 'ok' };
    } catch (error) {
        // Drizzle 오류 메시지는 바인딩 파라미터(user id·심볼)를 품는다 — 코드만 남긴다.
        logActionError('[setReportSymbolModeAction] save failed', error);
        return {
            status: 'error',
            code: 'storage_unavailable',
            message: t('modeSaveFailed'),
        };
    }
}
