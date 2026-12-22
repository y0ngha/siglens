'use client';

import { isMailAlertLaunched } from '@/entities/mail-alert/lib/mailAlertConstants';
import { useCurrentLocale } from '@/shared/i18n/LocaleContext';
import { brandName } from '@/shared/lib/brandName';
import { SymbolTabsSkeleton } from '@/views/symbol/SymbolTabsSkeleton';
import { SYMBOL_HEADER_PADDING } from '@/views/symbol/ui/header/headerStyles';

/**
 * 종목 진입 골격(`SymbolEntrySkeleton`)의 헤더 자리 — `SymbolLayoutHeader`의 바깥 모양을 그대로 본뜬
 * 정적 셸이다. 콜드 로드의 첫 페인트라 사용자가 실제로 보는 화면이고, 이 셸에서 실제 헤더로 바뀔 때
 * 튀지 않게 하는 것이 존재 이유다(DESIGN.md#DS-5).
 *
 * - **폭 구조가 같아야 한다.** 폭 규약이 갈리면 셸 자신의 브레드크럼과 탭이 어긋나고 전환 때 그만큼
 *   튄다. 현재 규약은 전폭 `px-4`다(근거는 `SymbolLayoutHeader` JSDoc).
 * - **위아래 여백이 같아야 한다.** 모바일이 데스크탑보다 좁다. 두 쪽이 `SYMBOL_HEADER_PADDING`을 함께 쓴다.
 * - **행 구조가 같아야 한다.** 모바일(sm 미만)은 이름 블록이 두 줄(이름 / 티커·공포 탐욕 칩)이고, sm 이상은
 *   이름 옆에 칩이 붙는 한 줄이다. 두 줄 합(42px)도 컨트롤(44px)보다 낮아 헤더 높이는 어느 폭에서든 같다 —
 *   차트 라우트는 첫 뷰포트 세로 예산이 빠듯해 헤더가 커지면 그만큼 캔들이 줄어든다.
 * - **컨트롤 칸이 같아야 한다.** 모바일은 [☆][알림][더보기], sm 이상은 [☆][알림][공유][설정].
 *   실제 헤더의 평단 칩은 회원 전용이라 게스트에겐 렌더되지 않아 자리를 두지 않는다(클러스터가 우측 정렬이라
 *   개수가 달라도 나머지 x는 안 밀린다). ☆는 회원·게스트 모두에게 하이드레이션 전부터 같은 크기로 그려진다.
 */
export function SymbolHeaderShellFallback() {
    // 클라이언트 그래프(`SymbolEntrySkeleton`)에서만 그려져 컨텍스트 로케일을 읽는다 —
    // 실제 헤더의 홈 마디(`brandName(locale)`)와 글자가 같아야 전환 때 폭이 튀지 않는다.
    const locale = useCurrentLocale();
    return (
        <header className={SYMBOL_HEADER_PADDING} aria-hidden="true">
            <div className="flex items-center gap-2 px-4 sm:gap-4">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                        {/* 실제 헤더처럼 모바일(sm 미만)에서는 홈 마디를 감춘다. */}
                        <span className="hidden font-mono text-xs tracking-[0.2em] text-secondary-500 uppercase sm:inline">
                            {brandName(locale)}
                        </span>
                        <span className="hidden text-secondary-500 sm:inline">
                            /
                        </span>
                        {/* 이름 줄: 모바일 20px(text-base leading-tight), sm 이상은 한 줄 이름 높이. */}
                        <span className="inline-block h-5 w-32 animate-pulse rounded bg-secondary-700 sm:h-7" />
                    </div>
                    {/* 둘째 줄(모바일): 티커와 공포 탐욕 칩. sm 이상은 칩만 이름 옆에 붙는다. 스냅샷이 null이어도
                        실제 헤더는 "공포 탐욕 데이터 부족" 칩을 그리므로 이 자리는 항상 채워진다. */}
                    <div className="flex items-center gap-2 sm:contents">
                        <span className="inline-block h-4 w-10 animate-pulse rounded bg-secondary-700 sm:hidden" />
                        <span className="inline-block h-5 w-20 animate-pulse rounded bg-secondary-700" />
                    </div>
                </div>
                <div className="flex shrink-0 items-center justify-end gap-2">
                    <span className="inline-block size-11 animate-pulse rounded-lg bg-secondary-700" />
                    {/* 공개 후의 "알림" 버튼 자리(아이콘형 size-11, 모든 로케일에서 같은 폭). 크립토·지수에서는
                        이 자리가 비어 한 칸 당겨지지만, 폴백은 자산 정보를 모르는 첫 페인트라 있는 쪽으로 잡는다. */}
                    {isMailAlertLaunched() && (
                        <span className="inline-block size-11 animate-pulse rounded-lg bg-secondary-700" />
                    )}
                    {/* sm 이상: 공유·설정. 모바일: 더보기 한 칸. */}
                    <span className="hidden size-11 animate-pulse rounded-lg bg-secondary-700 sm:inline-block" />
                    <span className="hidden size-11 animate-pulse rounded-lg bg-secondary-700 sm:inline-block" />
                    <span className="inline-block size-11 animate-pulse rounded-lg bg-secondary-700 sm:hidden" />
                </div>
            </div>
            <div className="mt-3">
                <SymbolTabsSkeleton />
            </div>
        </header>
    );
}
