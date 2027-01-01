import 'server-only';
import {
    peekMacroBriefingCacheEntry,
    type EconomySnapshot,
    type MacroBriefingCacheEntry,
    type RunMacroBriefingResult,
} from '@y0ngha/siglens-core';
import { takeVisitorTurn } from '@/shared/cache/generationSlot';
import { hasBriefingSummary } from '@/shared/cache/usableBriefing';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type {
    BriefingMarketContextOption,
    MacroBriefingActionResult,
} from '@/shared/lib/types';
import { getEconomySnapshot } from './economySnapshotCache';
import { macroBriefingSlot } from './macroBriefingSlot';
import { readMacroBriefingSeed } from './macroBriefingStaticCache';
import { runUsableMacroBriefing } from './runUsableMacroBriefing';

/** 화면에 줄 수 있는 저장된 브리핑. */
interface StoredMacroBriefing {
    readonly briefing: RunMacroBriefingResult;
}

/** 저장된 항목을 `cached` 결과로. 생성 시각이 없는 옛 항목은 화면이 시각을 그릴 수 없어 없는 것으로 본다. */
function toCachedResult(
    entry: MacroBriefingCacheEntry | null
): StoredMacroBriefing | null {
    if (entry === null || entry.generatedAt === null) return null;
    return {
        briefing: {
            status: 'cached',
            briefing: entry.briefing,
            generatedAt: entry.generatedAt,
        },
    };
}

/** 지금 입력의 캐시. 요약이 빈 브리핑은 없는 것으로 본다. */
async function readCachedMacroBriefing(
    snapshot: EconomySnapshot,
    marketContext: BriefingMarketContextOption
): Promise<StoredMacroBriefing | null> {
    const entry = await peekMacroBriefingCacheEntry(
        snapshot,
        undefined,
        marketContext
    );
    return entry !== null && hasBriefingSummary(entry.briefing)
        ? toCachedResult(entry)
        : null;
}

/** 프리웜이 남긴 seed. */
async function readSavedMacroBriefing(): Promise<StoredMacroBriefing | null> {
    return toCachedResult(await readMacroBriefingSeed());
}

/**
 * /economy 거시 브리핑 생성 — `submitMarketBriefingAction` 미러. 분석 스트림 라우트(`dispatch.ts`)가 부른다.
 *
 * `'use server'` 액션이 아니라 server-only 모듈이다. 시장 기대 맥락(`marketContext`)을 호출부(app)가 풀어 넘기는데, 액션으로
 * 두면 그 인자를 클라이언트가 보낼 수 있어 프롬프트에 들어가는 값을 임의로 정하게 된다. 그리고 economy 슬라이스가 시장 기대
 * 슬라이스를 import하면 둘이 서로를 부르는 순환이 된다(시장 기대가 경제 캘린더를 읽는다) — 그래서 맥락은 위에서 받는다.
 *
 * 캐시된 EconomySnapshot을 입력으로 core `runMacroBriefing`에 위임한다(redis HIT 시
 * cached, miss 시 생성). **User-Agent를 읽지 않는다** — 봇인지는 분석 스트림 라우트가 정해 `cacheOnly`로 넘긴다.
 * 그때는 캐시 → 프리웜 seed 순으로 저장된 것을 주고 다시 만들지 않는다. 둘 다 없을 때만 일반 경로로 만든다 — 크롤러가
 * 보는 페이지가 계속 비지 않게.
 *
 * ## 생성 횟수
 *
 * IP 기반 rate-limit은 없다. 대신 생성 자리(`macroBriefingSlot`, 크론과 같은 키)를 잡은 호출만 새로 만든다:
 * - 쓸 수 있는 답이 나오면 같은 UTC 날짜·같은 입력의 다음 방문은 캐시를 받는다.
 * - 실패 뒤의 대기(`GENERATION_BACKOFF_SECONDS`) 중이면 만들지 않고 seed를, 없으면 오류를 준다. 그래서 모델이 계속 깨진
 *   답을 줘도 대기마다 한 번이다.
 * - 누가 만드는 중이면 seed를, 없으면 core가 합쳐 주는 그 생성의 결과를 준다(`takeVisitorTurn`의 `join`).
 * Redis를 쓸 수 없으면 자리도 캐시도 없어 방문마다 만든다(fail-open). 클라이언트는 마운트에 한 번만 부른다
 * (`useMacroBriefing`의 `staleTime: Infinity`).
 */
export async function generateMacroBriefing(
    signal: AbortSignal | undefined,
    marketContext: BriefingMarketContextOption,
    cacheOnly: boolean = false
): Promise<MacroBriefingActionResult> {
    try {
        const snapshot = await getEconomySnapshot();
        // 읽기(`peekMacroBriefingStatic`·프리웜)와 같은 시장 기대 옵션을 준다 — 키에 접히는 값이다.
        const cached = await readCachedMacroBriefing(snapshot, marketContext);
        if (cached !== null) return cached;
        if (cacheOnly) {
            const saved = await readSavedMacroBriefing();
            if (saved !== null) return saved;
        }
        const turn = await takeVisitorTurn(
            macroBriefingSlot,
            undefined,
            readSavedMacroBriefing
        );
        if (turn.kind === 'stored') {
            return turn.saved ?? { ok: false, error: 'server_error' };
        }
        try {
            return {
                briefing: await runUsableMacroBriefing(
                    snapshot,
                    { signal, ...marketContext },
                    turn.kind === 'generate' ? turn.lease : null
                ),
            };
        } catch (error) {
            // 만들지 못했으면 이미 있는 글이 오류보다 낫다. 없으면 바깥 catch가 기록한다.
            const saved = await readSavedMacroBriefing();
            if (saved === null) throw error;
            console.error(
                '[generateMacroBriefing] failed, serving saved briefing:',
                redactDbErrorForLog(error)
            );
            return saved;
        }
    } catch (e) {
        console.error(
            '[generateMacroBriefing] failed:',
            redactDbErrorForLog(e)
        );
        return { ok: false, error: 'server_error' };
    }
}
