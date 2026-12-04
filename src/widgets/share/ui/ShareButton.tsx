'use client';

/**
 * 종목 헤더의 공유 진입점 — 공유 흐름 훅의 상태를 버튼과 공유 층(안내·지연 로드 패널)으로 그린다.
 */

import { useShareFlow } from '@/features/share/hooks/useShareFlow';
import { ShareTriggerButton } from './button/ShareTriggerButton';
import { preloadShareDialogs, ShareFlowLayers } from './ShareFlowLayers';

/**
 * 현재 분석 탭의 공유 버튼.
 *
 * 상태 머신(스냅샷 생성, 분석 완료 뒤 자동 진행, 네이티브 공유와 시트의 분기)은
 * `useShareFlow`가 갖고, 이 컴포넌트는 그 결과를 그리기만 한다.
 */
export function ShareButton() {
    const flow = useShareFlow();

    // 시트가 열린 채 버튼을 다시 누르면 닫는다. 공유를 다시 돌리면 같은 분석의
    // 스냅샷이 서버에 하나 더 만들어진다. 클릭 이벤트를 전달 방식(`intent`)으로 넘기지 않게 감싼다.
    const handleTriggerClick = (): void => {
        if (flow.sheetOpen) {
            flow.onSheetClose();
            return;
        }
        flow.onClick();
    };

    return (
        <div className="relative">
            <ShareTriggerButton
                buttonRef={flow.buttonRef}
                pending={flow.isMutating}
                expanded={flow.sheetOpen}
                describedById={
                    flow.unavailableVisible ? flow.describedById : undefined
                }
                onClick={handleTriggerClick}
                onPreload={preloadShareDialogs}
            />
            <ShareFlowLayers flow={flow} />
        </div>
    );
}
