'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { Drawer } from 'vaul';
import { cn } from '@/shared/lib/cn';
import {
    SNAP_PEEK,
    SNAP_POINTS_MUTABLE,
    type SnapPoint,
} from './constants/mobileSheet';
import { useMobileAnalysisSheet } from './hooks/useMobileAnalysisSheet';
import { useMobileSheetDrag } from './hooks/useMobileSheetDrag';

interface MobileAnalysisSheetProps {
    activeSnap: SnapPoint;
    onActiveSnapChange: (snap: SnapPoint) => void;
    children: ReactNode;
}

/**
 * 모바일 분석 바텀시트(vaul) — 차트 탭 AI 분석 패널을 담는 비모달 시트.
 *
 * `modal={false}`는 반드시 Radix Dialog까지 도달해야 한다. vaul 1.1.2는 이 prop을
 * 내부 `DialogPrimitive.Root`에 전달하지 않는 회귀가 있어(업스트림 이슈
 * https://github.com/emilkowalski/vaul/issues/496), Radix가
 * modal 모드로 동작하면 FocusScope가 시트 밖 입력의 포커스를 빼앗고(평단
 * 팝오버·헤더 검색·챗봇 입력이 모두 먹통), `hideOthers`가 앱 트리 전체에
 * `aria-hidden`을 붙이며, `body`에 `pointer-events: none`이 적용된다.
 *
 * 그래서 `.yarn/patches/vaul-npm-1.1.2-*.patch`로 passthrough를 복구했고,
 * `src/shared/lib/__tests__/vaulPatchIntegrity.test.ts`가 패치 유실을 감시한다.
 *
 * 이 패치의 제거 조건: 위 업스트림 이슈가 closed되고 vaul이
 * `modal` passthrough를 정식으로 릴리스하면, 다음을 전부 제거한다 —
 * (1) `.yarn/patches/vaul-npm-1.1.2-*.patch` 파일 자체, (2) `package.json`
 * `dependencies.vaul`의 `patch:vaul@npm%3A1.1.2#~/.yarn/patches/...` 지정자를
 * 평범한 semver 지정자로 되돌리기, (3)
 * `src/shared/lib/__tests__/vaulPatchIntegrity.test.ts`. vaul을 업그레이드하는
 * 순간 그 테스트는 설계상 실패한다(같은 파일의 JSDoc 참고) — 그것이 바로 이
 * 제거를 수행할 신호다.
 *
 * 비모달이라 포커스 트랩·스크롤 잠금·배경 `inert`가 없다 — 시트가 떠 있는 동안에도 차트와
 * 헤더를 계속 조작한다. `dismissible={false}`라 Escape·바깥 클릭으로 닫히지 않고 PEEK로
 * 내려갈 뿐이다(`handleOpenChange`).
 *
 * 하단 safe-area는 시트 상자(`Drawer.Content`)의 `pb-[env(safe-area-inset-bottom)]` 한 곳에서만
 * 준다. 안쪽 스크롤 영역은 그 위에 놓이므로 `pb-4`면 마지막 줄이 홈 인디케이터에 닿지 않는다 —
 * 안쪽에도 inset을 더하면 FULL에서 바닥 여백이 inset만큼 두 번 들어간다.
 */
export function MobileAnalysisSheet({
    activeSnap,
    onActiveSnapChange,
    children,
}: MobileAnalysisSheetProps) {
    const t = useTranslations('views.symbol');
    const {
        isOpen,
        isFullSnap,
        contentRef,
        drawerContentRef,
        handleOpenChange,
    } = useMobileAnalysisSheet({ activeSnap, onActiveSnapChange });

    useMobileSheetDrag({
        scrollElRef: contentRef,
        drawerElRef: drawerContentRef,
        isFullSnap,
        onSnapChange: onActiveSnapChange,
    });

    return (
        <Drawer.Root
            open={isOpen}
            onOpenChange={handleOpenChange}
            modal={false}
            dismissible={false}
            snapPoints={SNAP_POINTS_MUTABLE}
            activeSnapPoint={activeSnap}
            setActiveSnapPoint={onActiveSnapChange}
            handleOnly={isFullSnap}
            snapToSequentialPoint
        >
            <Drawer.Portal>
                <Drawer.Content
                    ref={drawerContentRef}
                    // h-[97svh] 고정 — vaul의 snap translateY는 뷰포트 고정값(예: PEEK 654.5px)이므로
                    // max-h로 두면 콘텐츠가 줄어들 때 드로어가 함께 축소되어 PEEK 위치에서
                    // 완전히 뷰포트 밖으로 밀려나는 "사라짐" 버그가 발생한다.
                    //
                    // FULL에서만 `touch-pan-y!`로 세로 패닝을 연다. vaul이 `[data-vaul-drawer]{touch-action:none}`을
                    // 레이어 밖 규칙으로 주입하고 자식은 조상의 `none`을 넓힐 수 없어서다. `!`는 빼면 안 된다 —
                    // 레이어 안 유틸리티는 important여야 레이어 밖의 일반 선언을 이긴다. 스크롤 컨테이너에서
                    // touch-action 교집합이 끊긴다는 명세대로라면 없어도 되지만, 그 경계 처리에 기대지 않는다.
                    // PEEK·HALF는 `none` 그대로 둬야 본문 드래그가 vaul 확장 제스처로 간다.
                    className={cn(
                        'fixed inset-x-0 bottom-0 z-50 flex h-[97svh] flex-col overflow-hidden overscroll-contain rounded-t-lg border-t border-secondary-700 bg-secondary-900 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-8px_rgba(0,0,0,0.6)] md:hidden',
                        isFullSnap && 'touch-pan-y!'
                    )}
                    // 시트 전체에 `aria-live`를 걸지 않는다 — 분석 본문이 바뀔 때마다 통째로
                    // 낭독된다. 진행 상태는 `AnalysisProgress`·`AnalysisToast`의 `role="status"`가 알린다.
                    // PEEK 밖(HALF/FULL)에서만 붙는다 — globals.css가 이 속성으로
                    // AskAiFab(z-60)을 숨긴다. 시트(z-50) 위로 떠서 분석 본문의
                    // 오른쪽 아래 글자를 가리는 걸 막기 위해서다. PEEK는 띠만
                    // 보이므로 FAB이 그대로 남는다.
                    data-sheet-expanded={
                        activeSnap !== SNAP_PEEK ? '' : undefined
                    }
                    // PEEK 띠가 화면 아래를 차지하는 동안 토스트를 띠 위로 올리는 표식(globals.css).
                    data-mobile-analysis-sheet=""
                >
                    <Drawer.Handle
                        // 시트에 pan-y를 열어도 핸들은 vaul 포인터 드래그 전용으로 남긴다. vaul 기본값
                        // (`[data-vaul-handle]{touch-action:pan-y}`, 레이어 밖)을 이기려면 `!`가 필요하다.
                        className="shrink-0 touch-none!"
                        aria-label={t('MobileAnalysisSheet.3298a7')}
                    />
                    <Drawer.Title className="sr-only">
                        {t('MobileAnalysisSheet.2f1956')}
                    </Drawer.Title>
                    <Drawer.Description className="sr-only">
                        {t('MobileAnalysisSheet.1ce2db')}
                    </Drawer.Description>
                    <div
                        ref={contentRef}
                        data-testid="mobile-analysis-sheet-scroll"
                        className={cn(
                            'min-h-0 flex-1 px-4 pt-3 pb-4',
                            isFullSnap ? 'overflow-y-auto' : 'overflow-hidden'
                        )}
                    >
                        {children}
                    </div>
                </Drawer.Content>
            </Drawer.Portal>
        </Drawer.Root>
    );
}
