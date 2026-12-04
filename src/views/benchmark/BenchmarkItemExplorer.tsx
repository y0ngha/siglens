'use client';

/**
 * 문항별 탐색기(클라이언트). 필터 카드와 문항 목록을 묶는다.
 */
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
    BENCHMARK_FILTER_ALL,
    type BenchmarkItem,
    type BenchmarkLevel,
    type BenchmarkTarget,
} from '@/entities/benchmark/types';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';
import { useBenchmarkExplorerState } from './hooks/useBenchmarkExplorerState';
import {
    collectBenchmarkFilterOptions,
    filterBenchmarkItems,
} from './lib/benchmarkFilter';
import { ExplorerFilters } from './ui/explorer/ExplorerFilters';
import { ExplorerItemRow } from './ui/explorer/ExplorerItemRow';

/**
 * 처음 펼쳐 보이는 문항 수. 나머지는 네이티브 `<details>`("나머지 문항 n개 보기") 안에 둔다 — 접혀 있어도
 * 내용은 서버 HTML·DOM에 그대로 있어(색인되는 페이지) 크롤러가 모든 문항을 읽는다.
 */
export const BENCHMARK_PAGE_SIZE = 20;

/** 필터별 보이는 개수. 필터가 바뀌면(뒤로·앞으로 가기 포함) `key`가 달라져 처음 개수로 돌아간다. */
interface PagingState {
    readonly key: string;
    readonly limit: number;
    /** 이 문항(`?open=`)을 보이게 하려고 늘린 적이 있으면 그 qid. 같은 문항으로 다시 늘리지 않는다. */
    readonly raisedFor: string | null;
}

interface Props {
    /** 측정 회차 id. 상세 파일 경로에 쓴다. */
    readonly round: string;
    readonly targets: readonly BenchmarkTarget[];
    /** 서버가 release에서 꺼내 넘긴 목록 메타. 이 컴포넌트는 release 모듈을 읽지 않는다. */
    readonly items: readonly BenchmarkItem[];
    /** 표와 같은 수준 이름(예: `L4 해석`). 서버가 번역해 넘긴다. */
    readonly levelNames: Readonly<Record<BenchmarkLevel, string>>;
}

/**
 * 문항별 탐색기. 목록 메타(질문·정답 요약·대상별 판정)는 props로 받아 서버에서도 그려진다.
 * 행을 펼칠 때만 답변 원문을 정적 JSON으로 받는다. 필터와 펼친 문항은 URL에 반영된다.
 */
export function BenchmarkItemExplorer({
    round,
    targets,
    items,
    levelNames,
}: Props) {
    const t = useTranslations('views.benchmark.explorer');
    const options = collectBenchmarkFilterOptions(
        items,
        targets.map(target => target.id)
    );
    const { filter, open, setFilter, resetFilter, toggleOpen } =
        useBenchmarkExplorerState(items, options);
    const visible = filterBenchmarkItems(items, filter);
    const filterKey = JSON.stringify(filter);
    const [paging, setPaging] = useState<PagingState>({
        key: filterKey,
        limit: BENCHMARK_PAGE_SIZE,
        raisedFor: null,
    });
    // 필터가 바뀌면(뒤로·앞으로 가기 포함) 렌더 중에 처음 개수로 되돌린다. 바뀐 필터를 상태에 기록하므로
    // 필터를 걸었다가 원래대로 되돌려도 앞서 늘린 개수가 되살아나지 않는다.
    if (paging.key !== filterKey) {
        setPaging({
            key: filterKey,
            limit: BENCHMARK_PAGE_SIZE,
            raisedFor: null,
        });
    }
    const baseLimit =
        paging.key === filterKey ? paging.limit : BENCHMARK_PAGE_SIZE;
    // 주소로 펼친 문항(`?open=`)이 접힌 구간에 있으면 처음 본 순간 그 문항까지 보이는 개수를 늘린다.
    // 펼친 문항을 접어도 개수는 그대로라 방금 보던 문항이 사라지지 않는다.
    const openIndex = visible.findIndex(item => item.qid === open);
    const needsRaise =
        open !== null &&
        openIndex >= baseLimit &&
        paging.key === filterKey &&
        paging.raisedFor !== open;
    if (needsRaise) {
        setPaging({ key: filterKey, limit: openIndex + 1, raisedFor: open });
    }
    const limit = needsRaise ? openIndex + 1 : baseLimit;
    const shown = visible.slice(0, limit);
    const rest = visible.slice(limit);
    // 대상을 고르면 목록의 판정 칩도 그 대상 것만 보인다.
    const shownTargets =
        filter.target === BENCHMARK_FILTER_ALL
            ? targets
            : targets.filter(target => target.id === filter.target);

    return (
        <div>
            <ExplorerFilters
                filter={filter}
                options={options}
                targets={targets}
                levelNames={levelNames}
                shownCount={visible.length}
                totalCount={items.length}
                onFilterChange={setFilter}
                onReset={resetFilter}
            />
            {visible.length === 0 ? (
                <p className="mt-4 text-sm text-secondary-400">{t('empty')}</p>
            ) : (
                <>
                    <ul className="mt-4 flex flex-col gap-2">
                        {shown.map(item => (
                            <ExplorerItemRow
                                key={item.qid}
                                round={round}
                                item={item}
                                targets={targets}
                                shownTargets={shownTargets}
                                levelNames={levelNames}
                                isOpen={open === item.qid}
                                onToggle={toggleOpen}
                            />
                        ))}
                    </ul>
                    {rest.length > 0 && (
                        // 필터가 바뀌면 `key`가 바뀌어 다시 접힌 채로 시작한다.
                        <details key={filterKey} className="group mt-4">
                            <summary
                                className={cn(
                                    BUTTON_OUTLINE,
                                    'min-h-11 w-full cursor-pointer list-none px-4 text-sm [&::-webkit-details-marker]:hidden'
                                )}
                            >
                                {t('restSummary', { count: rest.length })}
                                <ChevronDownIcon
                                    aria-hidden="true"
                                    className="size-4 transition-transform group-open:rotate-180"
                                />
                            </summary>
                            <ul className="mt-2 flex flex-col gap-2">
                                {rest.map(item => (
                                    <ExplorerItemRow
                                        key={item.qid}
                                        round={round}
                                        item={item}
                                        targets={targets}
                                        shownTargets={shownTargets}
                                        levelNames={levelNames}
                                        isOpen={open === item.qid}
                                        onToggle={toggleOpen}
                                    />
                                ))}
                            </ul>
                        </details>
                    )}
                </>
            )}
        </div>
    );
}
