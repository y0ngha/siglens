import 'server-only';
import { getDatabaseClient } from '@/shared/db/client';
import type { WatchlistItemRecord } from '@/shared/db/types';
import { DrizzleWatchlistRepository } from '../api';

/**
 * 회원의 관심종목을 최근에 담은 순으로 읽는다. 에이전트 도구들이 함께 쓰는 단일 읽기 경로다. 읽기 실패는 그대로 던지고,
 * 시간 제한과 개수 상한은 호출부가 정한다.
 */
export async function loadWatchlistNewestFirst(
    userId: string
): Promise<WatchlistItemRecord[]> {
    const rows = await new DrizzleWatchlistRepository(
        getDatabaseClient().db
    ).findByUser(userId);
    return rows.toSorted(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
    );
}
