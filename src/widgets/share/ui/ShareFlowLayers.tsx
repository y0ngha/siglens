'use client';

/**
 * 공유 흐름 훅(`useShareFlow`)의 상태를 그리는 층 — 안내 문구, 공유 시트, 확인 대화상자, 준비 중 모달.
 * 공유 버튼(`ShareButton`)과 모바일 종목 헤더의 "더보기" 메뉴가 같은 층을 쓴다. 둘 다 이 층을 `relative`
 * 앵커(자기 버튼을 감싼 요소) 안에 두므로 안내 문구와 시트는 그 버튼 아래에 붙는다.
 */

import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import type { UseShareFlowResult } from '@/features/share/hooks/useShareFlow';
import { ShareUnavailableNotice } from './button/ShareUnavailableNotice';

/*
 * 공유 시트·확인 대화상자·준비 중 모달은 **열릴 때** 받는다. 공유 진입점은 모든 종목 탭 헤더에 있지만
 * 누르는 사람은 소수라, 세 패널과 그 의존(포커스 트랩·클립보드 훅)을 종목 페이지 first-load에 실을 이유가
 * 없다. 셋 다 열린 동안만 마운트되는 컴포넌트라 조건부 마운트로 열림을 표현한다.
 *
 * 첫 클릭이 청크 왕복만큼 조용히 멈추지 않도록, 진입점에 포인터가 올라가거나 포커스가 가면 미리 받아
 * 둔다(`preloadShareDialogs`). 같은 모듈의 `import()`는 한 번만 받는다.
 */
const loadShareSheet = () => import('./ShareSheet');
const loadShareTriggerDialog = () => import('./ShareTriggerDialog');
const loadSharePreparingModal = () => import('./SharePreparingModal');

const ShareSheet = dynamic(() => loadShareSheet().then(m => m.ShareSheet), {
    ssr: false,
});
const ShareTriggerDialog = dynamic(
    () => loadShareTriggerDialog().then(m => m.ShareTriggerDialog),
    { ssr: false }
);
const SharePreparingModal = dynamic(
    () => loadSharePreparingModal().then(m => m.SharePreparingModal),
    { ssr: false }
);

export function preloadShareDialogs(): void {
    // 미리 받기는 최선 노력이다 — 실패해도 클릭 때 다시 받는다.
    void Promise.all([
        loadShareSheet(),
        loadShareTriggerDialog(),
        loadSharePreparingModal(),
    ]).catch(() => {});
}

interface ShareFlowLayersProps {
    flow: UseShareFlowResult;
}

export function ShareFlowLayers({ flow }: ShareFlowLayersProps) {
    const t = useTranslations('widgets.share');

    return (
        <>
            <ShareUnavailableNotice
                id={flow.describedById}
                visible={flow.unavailableVisible}
            />

            {flow.sheetOpen && flow.shareUrl && (
                <ShareSheet
                    shareUrl={flow.shareUrl}
                    tweetText={flow.tweetText}
                    title={t('ShareButton.shareTitle', { v0: flow.symbol })}
                    anchorRef={flow.buttonRef}
                    onClose={flow.onSheetClose}
                />
            )}

            {flow.triggerDialogOpen && (
                <ShareTriggerDialog
                    onConfirm={flow.onTriggerConfirm}
                    onCancel={flow.onTriggerCancel}
                />
            )}

            {flow.preparingOpen && (
                <SharePreparingModal
                    phase={flow.preparingPhase}
                    onClose={flow.onPreparingClose}
                    onRetry={flow.onPreparingRetry}
                />
            )}
        </>
    );
}
