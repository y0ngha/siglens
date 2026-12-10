import 'server-only';
import { cache } from 'react';
import {
    readExpectationsThroughCache,
    type ExpectationsLoad,
} from '@/entities/market-expectations/api/expectationsStaticCache';
import { liveExpectationsSource } from '@/entities/market-expectations/api/liveExpectationsSource';
import { assembleExpectationsDisplay } from '@/entities/market-expectations/lib/assembleExpectationsDisplay';

/**
 * `/market/expectations`의 화면 값. 메타데이터·본문·사이트맵이 같은 요청 안에서 한 번만 읽는다(`cache`).
 * 데이터 캐시는 한 시간이고 5%p 구간이 바뀐 tick이 `market-expectations` 태그로 먼저 비운다.
 */
export const loadMarketExpectationsStatic = cache(
    (): Promise<ExpectationsLoad> =>
        readExpectationsThroughCache(() =>
            assembleExpectationsDisplay(liveExpectationsSource, new Date())
        )
);
