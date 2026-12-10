'use client';

/**
 * @file PWA 설치 배너의 상태 훅과 그 옵션·반환 모양.
 */

import { useCallback, useState } from 'react';
// 읽기 전용: visitor-ping이 이미 저장한 방문 이력에서 첫 방문 날짜만 읽는다. 새 저장 키·전송은
// 없다(방침 v15 §7). visitor-ping은 이 슬라이스를 import하지 않는다(순환 방지).
import { readIsReturnVisitDay } from '@/features/visitor-ping/lib/visitHistoryStorage';
import { kstDateKey } from '@/shared/lib/etTimeUtils';
import { type PwaEnvironment } from '@/shared/lib/types';
import {
    readBannerDismissed,
    writeBannerDismissed,
} from '../lib/bannerDismissal';
import { readPwaEnvironment } from '../lib/detectPwaEnvironment';
import { useDeferredInstallPrompt } from './useDeferredInstallPrompt';
import { useFirstInputReveal } from './useFirstInputReveal';
import { useRegisterServiceWorker } from './useRegisterServiceWorker';

/** [[usePwaInstall]]이 `PwaBanner`에 넘기는 상태와 안정적인 핸들러. */
export interface UsePwaInstallReturn {
    /** 재방문일이고, 첫 입력이 끝났고, 사용자가 닫거나 설치를 수락하지 않았다. */
    showBanner: boolean;
    /** iOS에서 설치 버튼을 눌러 홈 화면 추가 안내 모달이 열려 있다. */
    showIosModal: boolean;
    /** iOS는 설치 프롬프트가 없어 버튼이 안내 모달을 연다. */
    isIos: boolean;
    /** iOS면 안내 모달을 열고, 아니면 받아 둔 브라우저 설치 프롬프트를 띄운다. */
    handleInstall: () => Promise<void>;
    /** 배너를 닫고 이 브라우저에 기억해 다음 로드부터 띄우지 않는다. */
    handleDismiss: () => void;
    /** iOS 안내 모달을 닫는다(배너는 남는다). */
    handleModalClose: () => void;
}

/** 설치 배너가 함께 켜는 서비스 워커 등록의 새로고침 정책을 호출 화면이 고르게 한다. */
export interface UsePwaInstallOptions {
    /** Passed to `registerServiceWorker` — see its `reloadOnUpdate`. */
    readonly reloadOnServiceWorkerUpdate?: boolean;
}

/**
 * PWA 설치 배너의 상태 기계 — 서비스 워커 등록, 환경 판정, 첫 입력 방아쇠, 설치 프롬프트,
 * 닫기 기억을 묶는다.
 *
 * 배너는 홈 화면 추가가 가능한 모바일 브라우저(이미 설치된 standalone·인앱 브라우저 제외)에서,
 * 이 브라우저에서 닫거나 설치를 수락한 적이 없고, 첫 방문일이 아닌 날(재방문일)일 때만 첫 입력 뒤에 뜬다.
 * 첫 방문일·이력을 읽을 수 없는 브라우저에서는 방아쇠 리스너도 설치 프롬프트 수신도 붙이지 않는다.
 */
export function usePwaInstall({
    reloadOnServiceWorkerUpdate = true,
}: UsePwaInstallOptions = {}): UsePwaInstallReturn {
    /** 이번 페이지에서 닫았거나 설치를 수락했다. */
    const [hidden, setHidden] = useState(false);
    const [showIosModal, setShowIosModal] = useState(false);
    // Lazy initializer: SSR prerender returns the server environment (window undefined);
    // the client's hydration render runs it again with the real window. Neither value
    // reaches the markup before the first input, so the two never mismatch.
    const [env] = useState<PwaEnvironment>(readPwaEnvironment);
    // 마운트 때 한 번 읽는다 — 이번 페이지에서 닫으면 `hidden`이 맡고, 방아쇠는 이미 발화했다.
    const [dismissedBefore] = useState(readBannerDismissed);
    // 재방문일부터만 띄운다. 마운트 때 한 번 읽어 두므로 `VisitorPing`이 첫 입력 뒤 이력을 앞으로 쓰는
    // 일(첫 방문일에 이력이 생기는 것)이 이번 페이지의 판정을 바꾸지 못한다. 서버 렌더에서는 `window`가
    // 없어 `false`지만 배너는 첫 입력 전에는 마크업에 나오지 않으므로(`showBanner = revealed && …`)
    // 하이드레이션 값이 달라도 어긋나지 않는다(`env`와 같은 이유).
    const [isReturnVisit] = useState(() =>
        readIsReturnVisitDay(kstDateKey(new Date()))
    );

    useRegisterServiceWorker(reloadOnServiceWorkerUpdate);
    // 아래 두 훅의 입력이라 그 직전에 둔다(`REACT.md#HK-1`의 예외).
    const enabled =
        env.isMobile &&
        !env.isStandalone &&
        !env.isInAppBrowser &&
        !dismissedBefore &&
        isReturnVisit;
    const revealed = useFirstInputReveal(enabled);
    const promptInstall = useDeferredInstallPrompt(enabled);

    const handleDismiss = useCallback(() => {
        setHidden(true);
        writeBannerDismissed();
    }, []);

    const handleInstall = useCallback(async () => {
        if (env.isIos) {
            setShowIosModal(true);
            return;
        }
        if (await promptInstall()) handleDismiss();
    }, [env.isIos, promptInstall, handleDismiss]);

    const handleModalClose = useCallback(() => setShowIosModal(false), []);

    return {
        showBanner: revealed && !hidden,
        showIosModal,
        isIos: env.isIos,
        handleInstall,
        handleDismiss,
        handleModalClose,
    };
}
