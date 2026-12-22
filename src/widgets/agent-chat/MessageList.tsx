'use client';

/**
 * 대화 기록 — 메시지 턴을 순서대로 그리고, 어느 턴에 어떤 동작(복사·다시 생성·편집·후속 질문)을
 * 붙일지 고른다. 스크롤 동작은 `useTranscriptScroll`, 턴 하나의 모양은 `message/*`가 맡는다.
 */
import { useTranslations } from 'next-intl';
import { Fragment, useState, type ReactNode } from 'react';
import {
    buildFeedbackContext,
    buildFeedbackTranscript,
} from '@/features/agent-chat/lib/feedbackTranscript';
import type { AgentUiMessage } from '@/features/agent-chat/model/types';
import { useCopyToClipboard } from '@/shared/hooks/useCopyToClipboard';
import { cn } from '@/shared/lib/cn';
import { ArrowDownIcon } from '@/shared/ui/StrokeIcons';
import { AI_RAISED_CONTROL } from './aiSurfaceStyles';
import { useRelatedPages } from './hooks/useRelatedPages';
import { useTranscriptScroll } from './hooks/useTranscriptScroll';
import { AssistantMessage } from './message/AssistantMessage';
import { EditMessageForm } from './message/EditMessageForm';
import { MessageActions } from './message/MessageActions';
import { SinceEarlierCard } from './message/SinceEarlierCard';
import { UserMessage } from './message/UserMessage';
import {
    SCROLL_BUTTON_CLASS,
    SCROLL_BUTTON_STRIP_ATTR,
    SCROLL_BUTTON_ZONE_CLASS,
} from './scrollButtonLayout';

interface Props {
    readonly messages: AgentUiMessage[];
    readonly streaming: boolean;
    readonly onRegenerate: () => void;
    readonly onEdit: (seq: number, text: string) => void;
    /** Sends a follow-up chip's text as the next user turn (same path as the composer). */
    readonly onSend: (text: string) => void;
    /** Main-site origin + locale prefix, for the "open on siglens" links under an answer. */
    readonly siteUrl: string;
    readonly localePrefix: string;
    /** 👍/👎에 싣는 대화 id. 새 대화의 첫 답이 끝나기 전엔 null. */
    readonly conversationId?: string | null;
    /** 비회원 대화는 저장되지 않아 평가에 대화·메시지 id를 싣지 않는다. 기본은 비회원(id를 싣지 않는 쪽). */
    readonly guest?: boolean;
    /**
     * 다시 연 저장된 대화에서만 — 이 메시지 바로 아래에 "분석 이후 달라진 점" 카드를 붙인다. 새 턴이 쌓여도 카드는
     * 열었을 때의 마지막 메시지 아래에 남고, 그 메시지가 사라지면(다시 생성·수정) 함께 사라진다.
     */
    readonly sinceEarlier?: {
        readonly conversationId: string;
        readonly afterMessageId: string;
    };
    /**
     * 끝난 마지막 답 아래에 붙는 한 줄(비회원 로그인 안내). 입력창 위에 고정하면 좁은 화면에서 읽는 자리를 늘 차지하므로 답과 함께
     * 스크롤된다. 답의 상자(`minHeight`) 안에 있어 질문을 화면 위에 맞추는 계산이 그대로다.
     */
    readonly endNote?: ReactNode;
}

const COPIED_RESET_MS = 1_500;

/**
 * 편집·다시 생성은 마지막 질문/답에만, 스트리밍이 아닐 때만 연다. 편집 중인 seq가 그 조건을
 * 벗어나면(스트리밍 시작, 다른 턴이 마지막이 됨) 폼을 닫는다.
 */
export function MessageList({
    messages,
    streaming,
    onRegenerate,
    onEdit,
    onSend,
    siteUrl,
    localePrefix,
    conversationId = null,
    guest = true,
    sinceEarlier,
    endNote,
}: Props) {
    const t = useTranslations('widgets.agent-chat');
    const [editingSeq, setEditingSeq] = useState<number | null>(null);
    const { copied, copy } = useCopyToClipboard(COPIED_RESET_MS);
    // 훅은 "방금 복사됐는가"만 안다 — 어느 메시지였는지는 여기서 기억한다.
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const {
        containerRef,
        contentRef,
        endRef,
        registerUserNode,
        activeMinHeight,
        showScrollButton,
        handleScroll,
        scrollToBottom,
        keepAtBottomIfWasThere,
    } = useTranscriptScroll(messages, streaming);
    // 끝난 답변의 링크·표시 이름 — 프레임마다 다시 계산하지 않는다(`useRelatedPages`).
    const { pagesById: relatedPagesById, labels: symbolLabels } =
        useRelatedPages(messages);

    const lastAssistant = messages.findLast(m => m.role === 'assistant');
    const lastUser = messages.findLast(m => m.role === 'user');
    // 편집 대상이 더는 편집 가능하지 않으면(스트리밍 시작, 다른 질문이 마지막이 됨) 렌더 중에 닫는다 —
    // 남겨 두면 스트리밍이 끝난 뒤 그 질문이 다시 마지막이 될 때 폼이 저절로 다시 열린다.
    if (editingSeq !== null && (streaming || lastUser?.seq !== editingSeq))
        setEditingSeq(null);

    // 독자가 본 그대로 복사한다 — 후속 질문 표시 줄은 서버가 이미 `followUps`로 떼어 냈다.
    const copyMessage = (m: AgentUiMessage): void => {
        setCopiedId(m.id);
        void copy(m.content);
    };

    const renderTurn = (m: AgentUiMessage, index: number) => {
        const isLast = index === messages.length - 1;
        const minHeight =
            isLast && activeMinHeight !== null ? activeMinHeight : undefined;
        // 편집할 수 있는 질문의 seq — 마지막 질문이고 스트리밍이 아닐 때만 있다.
        const editableSeq =
            m.role === 'user' && m === lastUser && !streaming
                ? m.seq
                : undefined;
        // 끝난 답변에만 👍/👎를 둔다 - 스트리밍·중단·실패한 말풍선은 평가할 응답이 아니다. 목록 전체가 아니라
        // 메시지별로 판단해, 새 턴이 스트리밍되는 동안에도 앞선 답변의 평가 상태가 언마운트되지 않는다.
        const feedback =
            m.role === 'assistant' && m.status === 'complete'
                ? {
                      resetKey: m.id,
                      target: {
                          surface: 'siglens_ai' as const,
                          context: buildFeedbackContext({
                              message: m,
                              index,
                              conversationId,
                              guest,
                          }),
                          getTranscript: () =>
                              buildFeedbackTranscript(messages, index),
                      },
                  }
                : undefined;
        const actions = (
            <MessageActions
                align={m.role === 'user' ? 'user' : 'assistant'}
                copied={copied && copiedId === m.id}
                onCopy={() => copyMessage(m)}
                onRegenerate={
                    m.role === 'assistant' && m === lastAssistant && !streaming
                        ? onRegenerate
                        : undefined
                }
                onEdit={
                    editableSeq === undefined
                        ? undefined
                        : () => setEditingSeq(editableSeq)
                }
                feedback={feedback}
            />
        );

        if (m.role === 'assistant') {
            return (
                <AssistantMessage
                    key={m.id}
                    message={m}
                    relatedPages={relatedPagesById.get(m.id) ?? []}
                    symbolLabels={symbolLabels}
                    showFollowUps={
                        m === lastAssistant &&
                        m.status === 'complete' &&
                        !streaming
                    }
                    onPickFollowUp={onSend}
                    siteUrl={siteUrl}
                    localePrefix={localePrefix}
                    minHeight={minHeight}
                    actions={actions}
                    endNote={
                        m === lastAssistant && !streaming ? endNote : undefined
                    }
                />
            );
        }

        return (
            <UserMessage
                key={m.id}
                content={m.content}
                images={m.images}
                nodeRef={registerUserNode(m.id)}
                minHeight={minHeight}
                actions={actions}
                editor={
                    editableSeq !== undefined && editingSeq === editableSeq ? (
                        <EditMessageForm
                            initialText={m.content}
                            onSave={text => {
                                onEdit(editableSeq, text);
                                setEditingSeq(null);
                            }}
                            onCancel={() => setEditingSeq(null)}
                        />
                    ) : undefined
                }
            />
        );
    };

    return (
        <div className="relative min-h-0 flex-1">
            <div
                ref={containerRef}
                role="log"
                // Programmatic focus target after the scroll-to-bottom click
                // (see `scrollToBottom`); not in the tab order, no ring —
                // `outline-hidden` (not `outline-none`) keeps the
                // forced-colors fallback outline.
                tabIndex={-1}
                aria-label={t('MessageList.logLabel')}
                // `overscroll-contain`: 끝에서 더 당겨도 바깥 페이지가 출렁이거나 Android의
                // 당겨서 새로고침이 걸리지 않는다 — 스크롤이 이 목록 안에서 끝난다.
                // 버튼이 떠 있는 동안은 영역을 버튼 띠(`SCROLL_BUTTON_ZONE_CLASS`)만큼 줄여, 버튼이 글을 가리지 않고
                // 띠 안에 놓인다. 줄었다는 표시(`SCROLL_BUTTON_STRIP_ATTR`)는 맨 아래 판정이 크기를 되돌려 재는 데 쓴다.
                className={cn(
                    'absolute inset-x-0 top-0 overflow-y-auto overscroll-contain focus:outline-hidden',
                    showScrollButton ? SCROLL_BUTTON_ZONE_CLASS : 'bottom-0'
                )}
                {...{
                    [SCROLL_BUTTON_STRIP_ATTR]: showScrollButton || undefined,
                }}
                onScroll={handleScroll}
            >
                <div
                    ref={contentRef}
                    className="mx-auto flex w-full max-w-3xl flex-col gap-7 px-4 py-8"
                >
                    {messages.map((m, i) => (
                        <Fragment key={m.id}>
                            {renderTurn(m, i)}
                            {sinceEarlier?.afterMessageId === m.id ? (
                                <SinceEarlierCard
                                    conversationId={sinceEarlier.conversationId}
                                    labels={symbolLabels}
                                    onAsk={onSend}
                                    onReveal={keepAtBottomIfWasThere}
                                    asking={streaming}
                                />
                            ) : null}
                        </Fragment>
                    ))}
                    <div ref={endRef} />
                </div>
            </div>
            {showScrollButton ? (
                <button
                    type="button"
                    onClick={scrollToBottom}
                    aria-label={t('MessageList.scrollToBottom')}
                    // 44px-ish touch target, matching the Composer's send/stop
                    // button (`size-11`, see Composer.tsx's `ACTION_SIZE`).
                    // 위치·크기(`SCROLL_BUTTON_CLASS`)는 `useTranscriptScroll`의 버튼 띠 계산과 같은 파일에서 온다.
                    className={cn(
                        AI_RAISED_CONTROL,
                        SCROLL_BUTTON_CLASS,
                        'absolute left-1/2 z-10 flex -translate-x-1/2 items-center justify-center rounded-full text-secondary-200 hover:text-secondary-100'
                    )}
                >
                    <ArrowDownIcon className="size-5" />
                </button>
            ) : null}
        </div>
    );
}
