'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { LlmProvider } from '@/shared/config/llmProviders';
import {
    BUTTON_GHOST,
    BUTTON_OUTLINE,
    BUTTON_OUTLINE_DANGER,
    BUTTON_PRIMARY,
} from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { LLM_PROVIDER_LABELS } from '@/shared/lib/llmProviderLabels';
import type { ApiKeyActionState } from '@/shared/lib/types';
import { useApiKeyForms } from '../hooks/useApiKeyForms';
import { useProviderCardFocus } from '../hooks/useProviderCardFocus';
import { ApiKeyInput } from './ApiKeyInput';
import { ApiKeyStatusMessage } from './ApiKeyStatusMessage';
import { PendingLabelSubmit } from './PendingLabelSubmit';

const PROVIDER_PLACEHOLDERS: Record<LlmProvider, string> = {
    anthropic: 'sk-ant-...',
    google: 'AIza...',
    openai: 'sk-...',
    deepseek: 'sk-...',
};

/** `disabled:` 대신 `aria-disabled:`로 잠그는 제출 버튼의 전송 중 모양(`PendingLabelSubmit`). */
const PENDING_PRIMARY =
    'aria-disabled:cursor-not-allowed aria-disabled:bg-secondary-700 aria-disabled:text-secondary-500';
const PENDING_OUTLINE_DANGER =
    'aria-disabled:cursor-not-allowed aria-disabled:border-border-control aria-disabled:text-secondary-500';

/** 접힌 줄의 버튼(등록하기·재등록·삭제). 줄 높이를 44px 터치 영역에 맞춘다(DESIGN.md#DS-23). */
const ROW_BUTTON = 'h-11 shrink-0 px-4 text-sm';

const IDLE_SAVE_STATE: ApiKeyActionState = { status: 'idle', message: null };

interface ProviderCardProps {
    provider: LlmProvider;
    isRegistered: boolean;
    /** 이 카드의 저장·삭제로 다시 마운트된 카드다. 포커스를 이어받는다. */
    restoreFocus: boolean;
    /** 포커스를 이어받은 뒤 부른다. 부모가 `restoreFocus` 요청을 지운다. */
    onFocusRestored: () => void;
    /**
     * 이 카드의 저장·삭제가 성공해 등록 여부가 `isRegistered`로 바뀌었다. 카드는
     * 새 등록 여부를 키로 다시 마운트된다. 재등록처럼 등록 여부가 그대로인 성공은
     * 재마운트가 없으므로 부르지 않는다.
     */
    onRegistrationChange: (
        provider: LlmProvider,
        isRegistered: boolean
    ) => void;
    /** 이 줄의 입력 폼이 열려 있다. 한 번에 한 줄만 열리도록 부모(`ApiKeySection`)가 정한다. */
    isOpen: boolean;
    /** '등록하기'·'재등록'(열기), '취소'·재등록 제출(닫기)에서 부른다. */
    onOpenChange: (open: boolean) => void;
}

/**
 * 프로바이더 하나의 BYOK 키 줄. 처음에는 접혀 있다. 등록 안 됨이면 '등록하기', 등록됨이면
 * '재등록'·'삭제'를 보이고, '등록하기'·'재등록'을 누르면 그 자리에서 입력 폼이 열린다.
 * 네 프로바이더의 입력칸과 '저장'이 한꺼번에 펼쳐져 있으면 무엇을 해야 하는지 보이지 않아서다.
 * 한 번에 한 줄만 열린다(채움 '저장'이 화면에 하나다). 다른 줄을 열면 이 줄은 닫히고, 입력하던 키는 버린다.
 * 등록 여부가 바뀌면 부모가 `key`로 다시 마운트하므로 편집 상태는 그때 저절로 초기화된다.
 *
 * 루트가 `<li>`라 부모는 `<ul>`(또는 `<ol>`)이어야 한다.
 */
export function ProviderCard({
    provider,
    isRegistered,
    restoreFocus,
    onFocusRestored,
    onRegistrationChange,
    isOpen,
    onOpenChange,
}: ProviderCardProps) {
    const [saveResultDismissed, setSaveResultDismissed] = useState(false);
    // 키는 분리 전 `ApiKeySection.*` 네임스페이스를 일부러 그대로 쓴다 — 옮기면 카탈로그만 의미 없이 갈아엎힌다.
    const t = useTranslations('features.api-key-management');
    const {
        saveState,
        saveFormAction,
        isSavePending,
        deleteState,
        deleteFormAction,
        isDeletePending,
    } = useApiKeyForms({
        onSuccess: kind => {
            const registeredAfter = kind === 'save';
            if (registeredAfter !== isRegistered) {
                onRegistrationChange(provider, registeredAfter);
            }
        },
    });
    const showSaveInput = isOpen;
    // REACT.md#HK-1 예외: 파생값 `showSaveInput`을 입력으로 받는다.
    const { inputRef, openFormRef } = useProviderCardFocus({
        showSaveInput,
        restoreFocus,
        onFocusRestored,
    });

    // 결과 영역은 전송 중부터 띄운다. 재등록은 제출하자마자 폼을 닫으므로 입력
    // 폼에 묶어 두면 그 결과(특히 실패)가 어디에도 보이지 않는다.
    // '취소'로 접은 뒤에는 지난 저장 결과(특히 실패)를 접힌 줄 아래에 남기지 않는다. 액션 상태는 되돌릴 수
    // 없어서 숨김 표시를 따로 두고, 다음 제출 때 푼다.
    const visibleSaveState = saveResultDismissed ? IDLE_SAVE_STATE : saveState;
    const showSaveStatus =
        showSaveInput || isSavePending || visibleSaveState.status !== 'idle';
    const showDeleteStatus =
        isRegistered && (isDeletePending || deleteState.status !== 'idle');
    const saveStatusId = `api-key-save-status-${provider}`;
    const deleteStatusId = `api-key-delete-status-${provider}`;

    // 재등록은 제출 즉시 폼을 닫는다. 실패하면 아래 결과 영역에 오류가 남고,
    // '재등록'을 다시 눌러 재시도한다.
    const handleSave = (formData: FormData): void => {
        setSaveResultDismissed(false);
        if (isRegistered) onOpenChange(false);
        saveFormAction(formData);
    };

    return (
        // E2E는 줄을 이 testid로 집는다. 스타일 클래스는 테스트가 기대도 되는 계약이
        // 아니라서 전용 앵커를 둔다.
        <li data-testid={`api-key-card-${provider}`} className="py-3">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <div className="flex min-w-0 items-center gap-2">
                    <span className="text-sm font-semibold text-secondary-100">
                        {LLM_PROVIDER_LABELS[provider]}
                    </span>
                    {isRegistered ? (
                        <span className="rounded-full bg-ui-success/10 px-2 py-0.5 text-xs text-ui-success-text ring-1 ring-ui-success/30">
                            {t('ApiKeySection.e848ed')}
                        </span>
                    ) : (
                        <span className="text-xs text-secondary-400">
                            {t('ApiKeySection.363c34')}
                        </span>
                    )}
                </div>
                {!showSaveInput &&
                    (isRegistered ? (
                        <div className="flex items-center gap-2">
                            <button
                                ref={openFormRef}
                                type="button"
                                onClick={() => onOpenChange(true)}
                                className={cn(BUTTON_OUTLINE, ROW_BUTTON)}
                            >
                                {t('ApiKeySection.fc669b')}
                            </button>
                            <form action={deleteFormAction} noValidate>
                                <input
                                    type="hidden"
                                    name="provider"
                                    value={provider}
                                />
                                <PendingLabelSubmit
                                    label={t('ApiKeySection.fc81e2')}
                                    pendingLabel={t('ApiKeySection.283e16')}
                                    aria-describedby={
                                        showDeleteStatus
                                            ? deleteStatusId
                                            : undefined
                                    }
                                    className={cn(
                                        BUTTON_OUTLINE_DANGER,
                                        PENDING_OUTLINE_DANGER,
                                        ROW_BUTTON
                                    )}
                                />
                            </form>
                        </div>
                    ) : (
                        <button
                            ref={openFormRef}
                            type="button"
                            onClick={() => onOpenChange(true)}
                            aria-label={t('ApiKeySection.registerLabel', {
                                v0: LLM_PROVIDER_LABELS[provider],
                            })}
                            className={cn(BUTTON_OUTLINE, ROW_BUTTON)}
                        >
                            {t('ApiKeySection.register')}
                        </button>
                    ))}
            </div>

            {showSaveInput && (
                <form
                    action={handleSave}
                    className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
                    noValidate
                >
                    <input type="hidden" name="provider" value={provider} />
                    <ApiKeyInput
                        ref={inputRef}
                        name="apiKey"
                        placeholder={PROVIDER_PLACEHOLDERS[provider]}
                        aria-label={t('ApiKeySection.apiKeyLabel', {
                            v0: LLM_PROVIDER_LABELS[provider],
                        })}
                        aria-describedby={saveStatusId}
                    />
                    <PendingLabelSubmit
                        label={t('ApiKeySection.1f1712')}
                        pendingLabel={t('ApiKeySection.9f6785')}
                        className={cn(
                            BUTTON_PRIMARY,
                            PENDING_PRIMARY,
                            'h-11 shrink-0 px-4 text-sm'
                        )}
                    />
                    <button
                        type="button"
                        onClick={() => {
                            onOpenChange(false);
                            setSaveResultDismissed(true);
                        }}
                        className={cn(
                            BUTTON_GHOST,
                            'h-11 shrink-0 px-2 text-sm'
                        )}
                    >
                        {t('ApiKeySection.19b2d1')}
                    </button>
                </form>
            )}

            {showSaveStatus && (
                <ApiKeyStatusMessage
                    id={saveStatusId}
                    state={visibleSaveState}
                    className="mt-1.5"
                />
            )}

            {showDeleteStatus && (
                <ApiKeyStatusMessage
                    id={deleteStatusId}
                    state={deleteState}
                    className="mt-1"
                />
            )}
        </li>
    );
}
