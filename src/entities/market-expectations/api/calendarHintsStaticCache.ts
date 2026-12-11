import 'server-only';
import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import { liveExpectationsSource } from '@/entities/market-expectations/api/liveExpectationsSource';
import { assembleExpectationsDisplay } from '@/entities/market-expectations/lib/assembleExpectationsDisplay';
import {
    buildCalendarHints,
    type CalendarHint,
} from '@/entities/market-expectations/lib/calendarHints';
import { MARKET_EXPECTATIONS_CACHE_TAG } from '@/entities/market-expectations/lib/expectationsCacheTag';
import { isOfflineBuild } from '@/shared/api/offlineBuild';
import { RELEASE_ID } from '@/shared/config/release';
import { SECONDS_PER_DAY } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';

/** 캐시 **안쪽**에서 "붙일 줄이 없다"를 알리는 신호. 던지면 데이터 캐시가 아무것도 저장하지 않는다. */
class NothingToCacheError extends Error {
    constructor() {
        super('nothing to cache');
        this.name = 'NothingToCacheError';
    }
}

/**
 * `/economy`가 캘린더 행에 붙이는 시장 기대 줄. 이 페이지의 revalidate(24시간)와 TTL을 맞춘 따로의 데이터 캐시다 —
 * 시장 기대 화면 캐시(`loadMarketExpectationsStatic`, 1시간)를 읽으면 이 페이지의 재생성 주기가 1시간으로 끌려 내려간다
 * (`src/app/CLAUDE.md#AP-1`). 화면 캐시를 거치지 않고 같은 조립 함수로 직접 만들며, 5%p 구간이 바뀐 tick이 화면 캐시와
 * 같은 태그로 비운다. 줄이 하나도 없거나 읽지 못하면 빈 배열이다: 시장 기대 줄은 보강이라 재생성 주기를 낮추지 않는다.
 *
 * 페이지가 24시간마다 다시 구워지므로 이 줄의 값은 최대 하루 묵을 수 있다(FAQ의 갱신 주기 문구와 같은 주기다).
 */
export const loadCalendarHintsStatic = cache(
    async (): Promise<readonly CalendarHint[]> => {
        if (isOfflineBuild()) return [];
        try {
            return await unstable_cache(
                async () => {
                    const hints = buildCalendarHints(
                        await assembleExpectationsDisplay(
                            liveExpectationsSource,
                            new Date()
                        )
                    );
                    if (hints.length === 0) throw new NothingToCacheError();
                    return hints;
                },
                [MARKET_EXPECTATIONS_CACHE_TAG, 'calendar-hints', RELEASE_ID],
                {
                    revalidate: SECONDS_PER_DAY,
                    tags: [MARKET_EXPECTATIONS_CACHE_TAG],
                }
            )();
        } catch (error) {
            if (!(error instanceof NothingToCacheError)) {
                console.error(
                    '[market-expectations] calendar hints read failed:',
                    redactDbErrorForLog(error)
                );
            }
            return [];
        }
    }
);
