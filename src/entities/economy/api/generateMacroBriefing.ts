import 'server-only';
import {
    peekMacroBriefingCacheEntry,
    runMacroBriefing,
    type EconomySnapshot,
} from '@y0ngha/siglens-core';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type {
    BriefingMarketContextOption,
    MacroBriefingActionResult,
} from '@/shared/lib/types';
import { getEconomySnapshot } from './economySnapshotCache';
import { readMacroBriefingSeed } from './macroBriefingStaticCache';

/**
 * 캐시 → 프리웜 seed 순으로 읽기만 한다(페이지의 `peekMacroBriefingStatic`과 같은 순서). 둘 다 없으면 `null`이다. 생성
 * 시각이 없는 옛 항목은 화면이 시각을 그릴 수 없어 없는 것으로 본다.
 */
async function readStoredMacroBriefing(
    snapshot: EconomySnapshot,
    marketContext: BriefingMarketContextOption
): Promise<MacroBriefingActionResult | null> {
    const cached = await peekMacroBriefingCacheEntry(
        snapshot,
        undefined,
        marketContext
    );
    const entry =
        cached !== null && cached.generatedAt !== null
            ? cached
            : await readMacroBriefingSeed();
    if (entry === null || entry.generatedAt === null) return null;
    return {
        briefing: {
            status: 'cached',
            briefing: entry.briefing,
            generatedAt: entry.generatedAt,
        },
    };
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
 * ## 서버사이드 rate-limit 없음 (known risk, documented)
 *
 * 현재 이 action에는 IP 기반 서버사이드 rate-limit이 없다. 기본 dedup은 두 계층으로
 * 제공된다:
 * 1. **core 캐시 키**: 같은 UTC 날짜 버킷·같은 입력이면 생성은 한 번뿐이고 이후는 cached다.
 * 2. **클라 mount-only 호출**: `useMacroBriefing` hook이 `useQuery` + `staleTime: Infinity`로
 *    마운트 1회만 호출한다(QueryClient 캐시가 살아있는 한 재호출 없음).
 *
 * 남은 위험: 동일 날짜 버킷 내 N명의 첫 방문자가 동시에 도착하면 N개의 worker job이
 * 제출될 수 있다. worker 비용·queue 압박이 문제가 되면 `@upstash/ratelimit`을 IP 키로
 * 도입해 이 action에 gate를 추가하면 된다(rate-limit 초과 시 `{ ok: false, error:
 * 'rate_limited' }` 반환으로 클라가 graceful 처리 가능).
 */
export async function generateMacroBriefing(
    signal: AbortSignal | undefined,
    marketContext: BriefingMarketContextOption,
    cacheOnly: boolean = false
): Promise<MacroBriefingActionResult> {
    try {
        const snapshot = await getEconomySnapshot();
        if (cacheOnly) {
            const stored = await readStoredMacroBriefing(
                snapshot,
                marketContext
            );
            if (stored !== null) return stored;
        }
        // 읽기(`peekMacroBriefingStatic`·프리웜)와 같은 시장 기대 옵션을 준다 — 키에 접히는 값이다.
        const briefing = await runMacroBriefing(snapshot, {
            signal,
            ...marketContext,
        });
        return { briefing };
    } catch (e) {
        console.error(
            '[generateMacroBriefing] failed:',
            redactDbErrorForLog(e)
        );
        return { ok: false, error: 'server_error' };
    }
}
