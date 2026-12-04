'use client';

/**
 * @file 리포트 종목 한 줄의 "상세" 스위치 훅.
 */

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useCallback, useState, useTransition } from 'react';
import { setReportSymbolModeAction } from '@/entities/email-report/actions/setReportSymbolModeAction';
import { useToast } from '@/shared/ui/ToastProvider';

/** [[useReportSymbolMode]]가 스위치에 넘기는 값. `toggle`은 진행 상태·종목이나 번역기·라우터·토스트가 바뀌면 새로 만들어진다. */
interface UseReportSymbolModeResult {
    /** 스위치가 보여 줄 값 — 저장이 가는 동안은 누른 값, 그 밖에는 서버가 계산한 값이다. */
    checked: boolean;
    /** 요청과 새로고침이 끝날 때까지 true. */
    pending: boolean;
    toggle: (next: boolean) => void;
}

/**
 * 종목을 상세로 받을지 요약으로 받을지 바꾼다. 누르면 스위치를 먼저 움직이고 저장한 뒤 `router.refresh()`로 서버가
 * 계산한 목록을 다시 그리게 한다 — 한 종목의 보기를 바꾸면 다른 종목의 상세·요약도 함께 바뀔 수 있고, 그 배치는
 * 서버의 `selectReportSymbols`만 안다. 실패하면(직접 고른 상세가 이미 상한인 경우 포함) 서버 값으로 되돌리고 액션이
 * 만든 이유를 토스트로 알린다(DESIGN.md#DS-21).
 *
 * 누른 값은 새로고침이 화면에 반영될 때 함께 걷어 낸다(같은 트랜지션). 먼저 걷어 내면 옛 값이 잠깐 보인다.
 */
export function useReportSymbolMode(
    symbol: string,
    isDetail: boolean
): UseReportSymbolModeResult {
    const [override, setOverride] = useState<boolean | null>(null);
    const [pending, startTransition] = useTransition();

    const t = useTranslations('features.email-report-settings');
    const router = useRouter();
    const { showToast } = useToast();

    const toggle = useCallback(
        (next: boolean) => {
            if (pending) return;
            setOverride(next);
            startTransition(async () => {
                const result = await setReportSymbolModeAction({
                    symbol,
                    mode: next ? 'detail' : 'summary',
                }).catch(() => null);
                if (result?.status === 'ok') {
                    router.refresh();
                    showToast({ message: t('ReportSymbolRow.savedToast') });
                } else {
                    showToast({
                        message:
                            result?.message ?? t('ReportSymbolChip.failed'),
                    });
                }
                startTransition(() => setOverride(null));
            });
        },
        [pending, symbol, t, router, showToast]
    );

    return { checked: override ?? isDetail, pending, toggle };
}
