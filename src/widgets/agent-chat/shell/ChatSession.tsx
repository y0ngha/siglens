'use client';

/**
 * 대화 세션 화면 — 스트림 하나를 소유하고 레일(데스크톱 `aside`·모바일 서랍), 대화 바, 본문
 * (빈 상태·골격·대화), 오류 배너, 입력창을 배치한다. `ChatShell`이 새 대화 때 key로 다시 마운트한다.
 * 입력창은 빈 대화에서도 대화가 시작된 뒤와 같은 아래 자리에 있고, 빈 화면의 소개와 질문 카드는 그 위 본문에 온다.
 */
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type {
    ChatMessageView,
    ConversationListItem,
} from '@/entities/chat-conversation/model';
import { useAgentStream } from '@/features/agent-chat/hooks/useAgentStream';
import { clearGuestChat } from '@/features/agent-chat/lib/guestChatStore';
import { BELOW_LG_MEDIA_QUERY } from '@/shared/config/viewport';
import { useHideOnScrollDown } from '@/shared/hooks/useHideOnScrollDown';
import { useOnClickOutside } from '@/shared/hooks/useOnClickOutside';
import { publishAgentTurnCompleted } from '@/shared/lib/agentTurnCompletedSignal';
import { Composer } from '../Composer';
import { ConversationSkeleton } from '../ConversationSkeleton';
import { EmptyState, type PendingSuggestions } from '../EmptyState';
import { useAgentErrorCopy } from '../hooks/useAgentErrorCopy';
import { useIdlePreload } from '../hooks/useIdlePreload';
import { useMediaQuery } from '../hooks/useMediaQuery';
import {
    useArrivalQuestion,
    useSendOnArrival,
} from '../hooks/useSendOnArrival';
import { useStripSsoParam } from '../hooks/useStripSsoParam';
import { Sidebar } from '../Sidebar';
import {
    conversationIdOf,
    isOtherConversation,
    livePath,
} from '../utils/conversationRoute';
import { GUEST_TURNS_PER_DAY } from '../utils/guestTurnLimit';
import { loginHref, signupHref } from '../utils/loginHref';
import { GuestNotice } from './GuestNotice';
import { MobileChatBar } from './MobileChatBar';
import { StreamErrorBanner } from './StreamErrorBanner';

/** `MessageList`의 바깥 상자와 같은 크기 — 청크가 오는 동안 Composer가 튀지 않게 자리를 잡는다. */
const MESSAGE_LIST_SLOT = 'relative min-h-0 flex-1';

/**
 * 대화 본문은 메시지가 생긴 뒤에만 필요하다. `MessageList`는 마크다운 렌더러(react-markdown +
 * remark-gfm)와 도구 칩·스크롤 로직을 끌고 오므로 빈 랜딩에서는 첫 로드 JS에서 뺀다. SSR은 켜
 * 둔다 — 저장된 대화(`/c/<id>`)는 서버 HTML에 본문이 그대로 실리고 하이드레이션이 그 청크를
 * 기다리는 동안 화면이 바뀌지 않는다.
 *
 * `import()`를 이 자리에 그대로 둔다 — Next가 정적으로 읽어 SSR 때 청크 preload를 심는다.
 */
const MessageList = dynamic(
    () => import('../MessageList').then(mod => mod.MessageList),
    { loading: () => <div className={MESSAGE_LIST_SLOT} /> }
);

/** 모바일 서랍(vaul). 데스크톱은 레일(`aside`)을 쓰므로 `lg` 미만에서만 불러온다. */
const SidebarDrawer = dynamic(
    () => import('../SidebarDrawer').then(mod => mod.SidebarDrawer),
    { ssr: false }
);

/** 위 `dynamic`과 같은 청크 — 번들러가 하나로 합친다. */
function loadMessageList(): void {
    void import('../MessageList');
}

interface ChatSessionProps {
    readonly conversationId: string | null;
    readonly initialMessages: ChatMessageView[];
    readonly conversationItems: ConversationListItem[];
    readonly onConversationCreated: (id: string, title: string) => void;
    readonly onConversationRenamed: (id: string, title: string) => void;
    readonly onConversationDeleted: (id: string) => void;
    /**
     * 새 대화로 세션을 다시 시작한다. 랜딩(`/`)에서 만든 대화에서 새 대화로 가면 같은 라우트라
     * Next가 다시 마운트하지 않으므로, 부모가 key를 바꿔 이 화면을 새로 만든다.
     */
    readonly onRestart: () => void;
    readonly signedIn: boolean;
    readonly localePrefix: string;
    readonly siteUrl: string;
    readonly currentPath: string;
    readonly suggestions?: PendingSuggestions | null;
    /** 진입 링크의 질문(`?q=`). 입력창에 채우고, `ask=1`로 메인 사이트에서 방금 눌러 왔으면 한 번 바로 보낸다. */
    readonly initialDraft?: string;
    /** 서버가 지금 비회원 대화를 저장하는가(`isGuestChatLogActive`). 비회원 화면의 안내 문구를 정한다. */
    readonly guestChatLogActive?: boolean;
    /** 모바일 서랍 아래에 둘 설정(비회원의 언어·테마). 회원은 헤더 아바타 메뉴에 있어 넘기지 않는다. */
    readonly drawerSettings?: ReactNode;
}

/**
 * - **골격**: 레일에서 다른 대화로 가는 동안 떠나온 대화 대신 골격을 그린다. 지금 화면의 대화는
 *   라우트 prop이 아니라 스트림의 대화 id로 판정한다 — 랜딩에서 만든 대화는 prop이 계속 null이라
 *   그 대화를 다시 눌러도 골격이 번쩍였다.
 * - **새 대화**: 이 셸에서 만든 대화를 연 채 랜딩 트리에 있으면 `onRestart`로 세션을 새로 만든다.
 * - **로그인 경로**: 돌아올 곳은 지금 화면(`livePath`)이다 — 서버가 준 경로는 첫 전송의
 *   `replaceState` 뒤에도 `/`라, 세션 만료 후 로그인하면 빈 새 대화로 돌아갔다.
 */
export function ChatSession({
    conversationId,
    initialMessages,
    conversationItems,
    onConversationCreated,
    onConversationRenamed,
    onConversationDeleted,
    onRestart,
    signedIn,
    localePrefix,
    siteUrl,
    currentPath,
    suggestions,
    initialDraft,
    guestChatLogActive = false,
    drawerSettings,
}: ChatSessionProps) {
    const t = useTranslations('widgets.agent-chat');
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [switchingConversation, setSwitchingConversation] = useState(false);
    const drawerRef = useRef<HTMLDivElement>(null);
    const drawerTriggerRef = useRef<HTMLButtonElement>(null);
    // 입력창의 숨은 파일 입력 — 빈 화면의 "차트 사진으로 묻기" 카드가 같은 첨부 창을 연다.
    const fileInputRef = useRef<HTMLInputElement>(null);
    // 진입 질문을 대신 보냈는가. 그 질문이 말풍선으로 화면에 있는 동안만 입력창을 비운다 — 서버가 받지 않아(하루 한도,
    // 연결 실패) 말풍선이 되돌려지면 입력창에 다시 채워 질문이 사라지지 않는다.
    const [sentOnArrival, setSentOnArrival] = useState(false);
    // 서랍은 비모달이다(모달 vaul은 모바일 입력에서 포커스를 빼앗았다). 비모달 vaul은 바깥 누름을
    // 무시하므로 여기서 닫는다. 트리거는 제외한다 — 자기 클릭이 서랍을 연다.
    useOnClickOutside(
        [drawerRef, drawerTriggerRef],
        () => setDrawerOpen(false),
        { enabled: drawerOpen }
    );
    // 사이트 헤더(AuthSessionHeaderClient)와 같은 훅 — 폰에서 헤더와 이 바가 함께 숨고 돌아온다.
    const chromeHidden = useHideOnScrollDown();
    const isBelowLg = useMediaQuery(BELOW_LG_MEDIA_QUERY);
    // 서랍이 열린 채 `lg` 이상으로 넓어지면 서랍은 언마운트되지만 `drawerOpen`이 남아 버튼의
    // `aria-expanded`가 틀리고, 다시 좁히면 저절로 열린다. 렌더 중에 바로 닫는다.
    if (!isBelowLg && drawerOpen) setDrawerOpen(false);

    // 스트림보다 먼저 정한다 — 보낼 참이면 비회원의 지난 대화를 되살리지 않고 새 대화로 시작한다.
    const arrivalQuestion = useArrivalQuestion({
        question: initialDraft,
        siteUrl,
        emptyConversation: initialMessages.length === 0,
    });
    const stream = useAgentStream({
        conversationId,
        initialMessages,
        guest: !signedIn,
        freshGuestConversation: arrivalQuestion !== null,
        // 별점 모달(VOC)이 이용 횟수를 세는 신호. 호스트는 채팅 트리 밖에 있다.
        onTurnComplete: publishAgentTurnCompleted,
        onConversationCreated: (id, title) => {
            window.history.replaceState(null, '', `${localePrefix}/c/${id}`);
            onConversationCreated(id, title);
        },
    });
    // 렌더 시점 판정(`guestChatLogActive`)은 저장 시작 시각 전에 연 탭에서 낡는다 — 서버가 meta 프레임으로 키를 준 순간부터는
    // 서버의 사실을 따른다.
    const guestStored = guestChatLogActive || stream.guestConversationStored;
    // 끊긴 답을 기다리는 동안(`resuming`)도 쓰는 중과 같다 — 전송은 막고 중지 버튼을 보여 준다.
    const turnActive =
        stream.status === 'streaming' || stream.status === 'resuming';
    const hasMessages = stream.messages.length > 0;
    // 저장된 대화를 열었을 때의 마지막 메시지 — "분석 이후 달라진 점" 카드가 붙는 자리다. 이 세션에서 만든 대화나
    // 새 턴에는 붙이지 않는다(열 때 한 번만 정한다). 첫 렌더로 충분한 이유: `useAgentStream`이 `initialMessages`를
    // 첫 렌더에 동기로 시드하고, 대화를 바꾸면 `/c/[id]`가 `ChatShell`을 대화 id로 key해 다시 마운트한다
    // (`ChatShell.sinceEarlierAnchor.test.tsx`).
    const [sinceEarlierAnchorId] = useState(() =>
        conversationId === null ? null : (stream.messages.at(-1)?.id ?? null)
    );
    const returnPath = livePath(
        localePrefix,
        currentPath,
        stream.conversationId
    );
    const login = loginHref(siteUrl, localePrefix, returnPath);
    const errorCopy = useAgentErrorCopy(stream.error, signedIn);

    useStripSsoParam();
    useSendOnArrival(arrivalQuestion, question => {
        setSentOnArrival(true);
        void stream.send(question);
    });
    // 빈 랜딩: 첫 전송 때 본문 청크를 기다리며 빈 자리가 보이지 않도록 미리 받아 둔다.
    useIdlePreload(loadMessageList, !hasMessages);

    // 방문 중 만료된 세션은 스트림 라우트의 401로 드러난다 — 입력창이 막힌 채 죽은 배너로 두지
    // 않고 로그인 CTA와 같은 핸드오프로 보낸다.
    useEffect(() => {
        if (stream.error === 'unauthenticated') window.location.href = login;
    }, [stream.error, login]);

    const handleNavigationStart = (href: string): void => {
        const target = conversationIdOf(href);
        if (
            target === null &&
            conversationId === null &&
            stream.conversationId !== null
        ) {
            onRestart();
            return;
        }
        // 지금 열린 대화를 다시 누른 것이면 골격을 그리지 않는다 — 보던 대화를 지웠다가 같은
        // 대화로 되돌리는 깜빡임이 된다.
        setSwitchingConversation(
            isOtherConversation(target, stream.conversationId)
        );
    };

    const sidebar = (
        <Sidebar
            items={conversationItems}
            onRenamed={onConversationRenamed}
            onDeleted={onConversationDeleted}
            activeId={stream.conversationId}
            localePrefix={localePrefix}
            signedIn={signedIn}
            loginHref={login}
            signupHref={signupHref(siteUrl, localePrefix, returnPath)}
            siteUrl={siteUrl}
            onNavigationStart={handleNavigationStart}
            onNavigate={() => {
                setDrawerOpen(false);
                setSwitchingConversation(false);
            }}
        />
    );
    // 본문: 대화 전환 중엔 골격, 메시지가 없으면 빈 화면(소개와 질문 카드), 그 밖엔 대화 기록.
    const renderBody = (): ReactNode => {
        if (switchingConversation) return <ConversationSkeleton />;
        if (!hasMessages)
            return (
                <EmptyState
                    localePrefix={localePrefix}
                    signedIn={signedIn}
                    loginHref={login}
                    onPick={text => void stream.send(text)}
                    onAttachImage={() => fileInputRef.current?.click()}
                    suggestions={suggestions}
                />
            );
        return (
            <MessageList
                // 실제 대화 전환에서만 다시 마운트해 "맨 아래로 즉시" 마운트 effect가 그때만
                // 돌게 한다(spec §3.9). 라우트 prop으로 키를 잡는다 — 새 대화의 첫 전송은 턴
                // 도중(SSE `meta`)에 스트림 id를 정하므로, 그걸로 키를 잡으면 첫 답이 흐르기
                // 시작할 때 다시 마운트돼 첫 턴의 전송 고정 스크롤이 깨진다.
                key={conversationId}
                messages={stream.messages}
                streaming={turnActive}
                onRegenerate={() => void stream.regenerate()}
                onEdit={(seq, text) => void stream.edit(seq, text)}
                onSend={text => void stream.send(text)}
                siteUrl={siteUrl}
                localePrefix={localePrefix}
                conversationId={stream.conversationId}
                guest={!signedIn}
                sinceEarlier={
                    signedIn &&
                    conversationId !== null &&
                    sinceEarlierAnchorId !== null
                        ? {
                              conversationId,
                              afterMessageId: sinceEarlierAnchorId,
                          }
                        : undefined
                }
                endNote={
                    signedIn ? undefined : (
                        <GuestNotice loginHref={login} stored={guestStored} />
                    )
                }
            />
        );
    };
    return (
        <div className="flex min-h-[calc(100dvh-var(--header-h))]">
            {/* 사이트 헤더 아래 뷰포트 높이로 고정 — 긴 목록이 페이지를 늘이지 않고 레일 안에서 스크롤한다. */}
            <aside className="surface-rail sticky top-(--header-h) hidden h-[calc(100dvh-var(--header-h))] w-64 shrink-0 self-start bg-secondary-950 lg:block">
                {sidebar}
            </aside>
            {isBelowLg ? (
                <SidebarDrawer
                    open={drawerOpen}
                    onOpenChange={setDrawerOpen}
                    contentRef={drawerRef}
                    title={t('ChatShell.9a7569')}
                    homeHref={`${siteUrl}${localePrefix}/`}
                    homeLabel={t('Sidebar.backToSiglens')}
                    closeLabel={t('ChatShell.closeConversations')}
                    settings={drawerSettings}
                >
                    {sidebar}
                </SidebarDrawer>
            ) : null}
            {/* 대화 영역이 이 문서의 주 콘텐츠다 — `<main>`이 없으면 보조 기술의 "본문으로 건너뛰기"가
                갈 곳이 없다(대화 목록은 `<aside>`, 사이트 헤더는 `<header>`). */}
            <main className="flex min-w-0 flex-1 flex-col">
                <MobileChatBar
                    drawerOpen={drawerOpen}
                    hidden={chromeHidden}
                    triggerRef={drawerTriggerRef}
                    onOpenDrawer={() => setDrawerOpen(true)}
                    newChatHref={`${localePrefix}/`}
                    onNewChat={signedIn ? undefined : clearGuestChat}
                    hasMessages={hasMessages}
                />
                {renderBody()}
                {errorCopy.message !== null &&
                stream.error !== 'unauthenticated' ? (
                    <StreamErrorBanner
                        message={errorCopy.message}
                        offerLogin={errorCopy.offerLogin}
                        retryable={errorCopy.retryable}
                        loginHref={login}
                        onRetry={() => void stream.retry()}
                    />
                ) : null}
                {/* 입력창은 빈 화면과 대화에서 같은 자리(형제 순서)에 둔다 — 첫 질문을 보내도 다시 마운트되지 않아
                    글·첨부·포커스가 그대로다. */}
                <Composer
                    disabled={false}
                    streaming={turnActive}
                    remainingTurns={stream.remaining?.turns ?? null}
                    guestDailyTurns={signedIn ? undefined : GUEST_TURNS_PER_DAY}
                    onSend={(text, images) => void stream.send(text, images)}
                    onStop={stream.stop}
                    initialValue={
                        sentOnArrival && hasMessages ? undefined : initialDraft
                    }
                    fileInputRef={fileInputRef}
                    restoredDraft={stream.restoredDraft}
                />
            </main>
        </div>
    );
}
