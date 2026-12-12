'use client';

/**
 * 사이트 공지 팝업 — 공지 큐의 첫 공지를 모달(모바일은 바텀시트)로 띄운다.
 */
import { useRef, useState } from 'react';
import { useBackdropDismiss } from '@/shared/hooks/useBackdropDismiss';
import { usePageScrollLocked } from '@/shared/hooks/useBodyScrollLock';
import { useAppPathname } from '@/shared/i18n/useAppPathname';
import { cn } from '@/shared/lib/cn';
import { SURFACE_FLOATING } from '@/shared/lib/surfaceStyles';
import { useNoticeDialogFocus } from '../hooks/useNoticeDialogFocus';
import { useNoticePopup } from '../hooks/useNoticePopup';
import { useUserBusyElsewhere } from '../hooks/useUserBusyElsewhere';
import { NoticeDialogBody } from './dialog/NoticeDialogBody';
import { NoticeDialogFooter } from './dialog/NoticeDialogFooter';
import { NoticeDialogHeader } from './dialog/NoticeDialogHeader';

const MODAL_TITLE_ID = 'notice-modal-title';

/**
 * 사이트 공지 팝업. 데이터/큐 로직은 `useNoticePopup`, 키보드·포커스는
 * `useNoticeDialogFocus`에 위임하고, 이 컴포넌트는 모달 껍데기와 조립만 담당한다.
 * - 배경 클릭 / Esc / "닫기" / 공지의 사이트 안 링크로 이동 = 임시 닫기(다음 방문 시 재노출)
 * - "다시 보지 않기" = localStorage에 ID 영구 저장
 */
export function NoticePopup() {
    // 한 번 화면에 띄운 공지의 id. 띄운 뒤에는 다른 표면이 열려도 거두지 않는다(아래 `current`).
    const [shownId, setShownId] = useState<string | null>(null);
    const dialogRef = useRef<HTMLDivElement>(null);
    // `notices.path_pattern`은 운영자가 넣는 접두사 없는 경로(`/market`, `/symbol/*`)다.
    // 접두사가 붙은 경로로 매칭하면 비-ko 사용자에게 **경로 지정 공지가 전부 사라진다**
    // (전역 공지만 남는다).
    const pathname = useAppPathname();
    const { queue, advance, dontShowAgain } = useNoticePopup(pathname);
    const scrollLocked = usePageScrollLocked();

    const next = queue[0] ?? null;
    // 아직 띄우지 않은 공지가 기다릴 때만 문서를 관찰한다.
    const busyElsewhere = useUserBusyElsewhere(
        next !== null && next.id !== shownId
    );
    const otherSurfaceOpen = scrollLocked || busyElsewhere;
    // 페이지 스크롤을 잠근 표면(전체화면 검색 오버레이·모바일 메뉴 드로어)이 열려 있으면 새
    // 공지를 띄우지 않고 그 표면이 닫힐 때까지 미룬다. 공지는 첫 입력 뒤에 뜨는데(`useDeferredReveal`)
    // 그 첫 입력이 검색 버튼 탭이기 쉽다 — 그대로 띄우면 검색 결과를 덮고, 다이얼로그 포커스가
    // 검색 입력의 포커스를 빼앗아 치던 글자가 입력에 들어가지 않았다.
    // 글자 입력칸에 포커스가 있거나 다른 대화상자가 열려 있을 때도 같은 이유로 미룬다(`useUserBusyElsewhere`) —
    // 입력을 끝내고 포커스가 빠지거나 대화상자가 닫히면 그때 뜬다.
    // 이미 떠 있는 공지는 그대로 둔다: 거뒀다 다시 띄우면 포커스 트랩이 풀리며 공지를 띄우기 전
    // 요소로 포커스를 되돌려, 방금 열린 표면의 포커스를 오히려 빼앗는다.
    const current =
        next !== null && (next.id === shownId || !otherSurfaceOpen)
            ? next
            : null;
    if (current !== null && current.id !== shownId) setShownId(current.id);
    // 열림 여부와 포커스 이동 기준이 지금 보이는 공지(`current`)라 그 파생 직후에 둔다.
    useNoticeDialogFocus(dialogRef, current?.id ?? null, advance);
    const backdropDismiss = useBackdropDismiss(advance);

    if (current === null) return null;

    return (
        <div
            role="presentation"
            data-testid="notice-modal-backdrop"
            // 모바일(<640px)은 전체 화면을 덮지 않는다 — 검색 유입의 첫 화면을
            // 가리는 오버레이가 구글의 모바일 인터스티셜 판정 대상이다. 화면 아래에
            // 붙는 시트라 뒤 콘텐츠가 보인다. 데스크톱은 중앙 오버레이(딤 + blur는
            // sm 이상에서만).
            className="fixed inset-x-0 bottom-0 z-9999 sm:inset-0 sm:flex sm:items-center sm:justify-center sm:bg-secondary-950/80 sm:px-4 sm:backdrop-blur-sm"
            // 배경 클릭 닫기는 편의 기능(닫기 경로는 Escape + 닫기 버튼). target 비교로
            // 처리해 내부 컨테이너에 stopPropagation 핸들러를 달지 않는다 — role="dialog"에
            // 마우스 핸들러를 붙이면 a11y 린트가 "비인터랙티브 요소 인터랙션"으로 잡는다.
            // 누른 곳도 배경이어야 닫힌다(패널 안에서 드래그하다 바깥에서 떼면 닫지 않는다).
            onPointerDown={backdropDismiss.onPointerDown}
            onClick={backdropDismiss.onClick}
        >
            <div
                ref={dialogRef}
                tabIndex={-1}
                data-testid="notice-modal-content"
                role="dialog"
                aria-modal="true"
                aria-labelledby={MODAL_TITLE_ID}
                // 바텀시트 토큰은 `MobileAnalysisSheet`과 맞춘다(상단 라운드,
                // secondary-700 보더, safe-area 여백). sm 이상에서 중앙 카드로 돌아간다.
                // 페이지의 카드를 덮는 다이얼로그라 경계선을 유지하는 `SURFACE_FLOATING`이다.
                // 표면이 모든 모서리를 lg로 둥글리므로, 모바일 바텀시트는
                // 하단만 명시적으로 되돌린다(`rounded-b-none`) — sm 이상에서
                // `sm:rounded-b-lg`로 다시 카드 모양을 완성한다.
                className={cn(
                    SURFACE_FLOATING,
                    'flex max-h-[85dvh] w-full flex-col rounded-b-none p-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] sm:max-w-md sm:rounded-b-lg sm:pb-5'
                )}
            >
                <NoticeDialogHeader
                    titleId={MODAL_TITLE_ID}
                    title={current.title}
                />
                <NoticeDialogBody notice={current} onNavigate={advance} />
                <NoticeDialogFooter
                    onDontShowAgain={dontShowAgain}
                    onClose={advance}
                />
            </div>
        </div>
    );
}
