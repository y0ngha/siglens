import 'server-only';
import { getTranslations } from 'next-intl/server';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { getAssetInfo } from '@/entities/ticker/server/getAssetInfo';
import { WATCHLIST_MAX_MEMBER } from '@/shared/config/watchlist';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { Locale } from '@/shared/i18n/locales';
import { logActionError } from '@/shared/lib/logActionError';
import { DrizzleWatchlistRepository } from '../api';
import { isRawWatchlistInput } from '../lib/isRawWatchlistInput';
import { normalizeWatchlistLabel } from '../lib/normalizeWatchlistLabel';
import { toWatchlistView } from '../lib/toWatchlistView';
import { validateWatchlistSymbol } from '../lib/validateWatchlistSymbol';
import type { AddWatchlistResult } from '../model';

type CompanyNameResolution =
    | { status: 'ok'; companyName: string | null }
    | { status: 'symbol_not_found' };

/**
 * 저장할 표시명을 정한다. `getAssetInfo`가 `null`이면 없는 심볼, **던지면**(FMP·DB 장애)
 * 호출부 라벨로 진행한다 — 이름 하나 때문에 담기가 막히면 안 된다.
 */
async function resolveCompanyName(
    symbol: string,
    label: string
): Promise<CompanyNameResolution> {
    const fallback = normalizeWatchlistLabel(label, symbol);
    try {
        const info = await getAssetInfo(symbol);
        if (info === null) return { status: 'symbol_not_found' };
        // 호출부 라벨이 진짜 표시명이면 그것을 쓴다 — 병합으로 들어온 항목(현지화된 라벨)과
        // 한 목록에서 섞이지 않게. `getAssetInfo` 이름은 라벨이 없을 때(= 심볼 그대로)의 대체값.
        return { status: 'ok', companyName: fallback ?? info.name ?? null };
    } catch (error) {
        console.warn(
            '[addWatchlistItem] symbol verification unavailable, proceeding',
            redactDbErrorForLog(error)
        );
        return { status: 'ok', companyName: fallback };
    }
}

/**
 * 회원 관심종목에 한 건 담는다(`POST /api/watchlist/items`가 쓴다). 비로그인은 `unauthenticated` 결과. 심볼 존재는
 * `getAssetInfo`로 본다(보유 액션과 동일): `null`이면 `symbol_not_found`, **던지면**(FMP·DB
 * 장애) 호출부가 넘긴 표시명으로 저장을 진행한다 — 이름 하나 때문에 담기가 막히면 안 된다.
 */
export async function addWatchlistItem(
    input: unknown,
    locale: Locale
): Promise<AddWatchlistResult> {
    // `/api/*`는 next-intl 미들웨어 밖이라 요청 로케일이 없다. 호출부가 헤더에서 읽은 로케일을 넘긴다.
    const t = await getTranslations({
        locale,
        namespace: 'entities.watchlist.action',
    });
    const user = await getCurrentUser();
    if (user === null) {
        return {
            status: 'error',
            code: 'unauthenticated',
            message: t('unauthenticated'),
        };
    }
    if (!isRawWatchlistInput(input)) {
        return {
            status: 'error',
            code: 'invalid_symbol',
            message: t('invalidInput'),
        };
    }
    const validated = validateWatchlistSymbol(input.symbol);
    if (!validated.ok) {
        return {
            status: 'error',
            code: 'invalid_symbol',
            message: t('invalidSymbol'),
        };
    }
    const { symbol } = validated;

    try {
        const { db } = getDatabaseClient();
        const repo = new DrizzleWatchlistRepository(db);
        const resolved = await resolveCompanyName(symbol, input.label);
        if (resolved.status === 'symbol_not_found') {
            return {
                status: 'error',
                code: 'symbol_not_found',
                message: t('symbolNotFound'),
            };
        }

        // 상한 판정은 저장소가 회원 단위 잠금 안에서 한다 — 개수를 먼저 읽고 따로 넣으면
        // 동시 탭이 둘 다 통과한다. 이미 담긴 심볼은 상한과 무관하게 멱등 성공이다.
        const outcome = await repo.addWithinLimit(
            {
                userId: user.id,
                symbol,
                companyName: resolved.companyName,
            },
            WATCHLIST_MAX_MEMBER
        );
        if (outcome.status === 'limit_reached') {
            return {
                status: 'error',
                code: 'limit_reached',
                message: t('limitReached', { v0: WATCHLIST_MAX_MEMBER }),
            };
        }
        return {
            status: 'ok',
            item: toWatchlistView(outcome.item),
            created: outcome.created,
        };
    } catch (error) {
        // Drizzle 오류 메시지는 바인딩 파라미터(user id·심볼)를 품는다 — 코드만 남긴다.
        logActionError('[addWatchlistItem] add failed', error);
        return {
            status: 'error',
            code: 'storage_unavailable',
            message: t('saveFailed'),
        };
    }
}
