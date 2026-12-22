'use client';

/**
 * 답 한 턴 — 마크 옆 본문(도구 활동, 마크다운 또는 재작성 초안·생각 중 점), 상태 안내,
 * 관련 종목 링크, 관련 글 링크, 후속 질문 칩.
 */
import { useTranslations } from 'next-intl';
import { useContext, useMemo, type ReactNode } from 'react';
import type {
    ChatChartBlock,
    ChatChartTimeframe,
} from '@/entities/chat-conversation/types';
import type { RelatedSymbolPage } from '@/features/agent-chat/lib/relatedSymbolPages';
import type { AgentUiMessage } from '@/features/agent-chat/model/types';
import { AgentMarkdown } from '../AgentMarkdown';
import { ChatChartSlot } from '../model/chatChartSlot';
import { SiglensMark } from '../SiglensMark';
import { ToolActivity } from '../ToolActivity';
import {
    chartAnalysisFollowUps,
    chartSymbolLabel,
    drawableBlockCaption,
} from '../utils/chartCaption';
import { messageCharts } from '../utils/messageCharts';
import { messageMarketLinks } from '../utils/messageMarketLinks';
import { messageProposals } from '../utils/messageProposals';
import { runningAnalysis } from '../utils/waitingQuote';
import { FollowUps } from './FollowUps';
import { MakingAnalysis } from './MakingAnalysis';
import { MarketLinks } from './MarketLinks';
import { PriceAlertProposalCard } from './PriceAlertProposalCard';
import { RelatedPages } from './RelatedPages';
import { Thinking } from './Thinking';

interface AssistantMessageProps {
    readonly message: AgentUiMessage;
    readonly relatedPages: RelatedSymbolPage[];
    readonly symbolLabels: Readonly<Record<string, string>>;
    /** 후속 질문 칩을 그릴지 — 끝난 마지막 답이고 스트리밍 중이 아닐 때만. */
    readonly showFollowUps: boolean;
    readonly onPickFollowUp: (text: string) => void;
    readonly siteUrl: string;
    readonly localePrefix: string;
    readonly minHeight: number | undefined;
    readonly actions: ReactNode;
    /** 답 맨 아래에 붙는 한 줄(비회원 로그인 안내). 마지막 답에만 온다. */
    readonly endNote?: ReactNode;
}

/**
 * 답은 말풍선 없이 작은 마크 아래 글로 읽힌다. `aria-live`는 지금 바뀌는 턴 하나에만 건다 —
 * 로그 전체에 걸면 토큰마다 대화 전체를 다시 읽는다. 서버가 후속 질문 표시 줄을 이미 떼어 내
 * `content`가 곧 보이는 본문이다.
 */
export function AssistantMessage({
    message: m,
    relatedPages,
    symbolLabels,
    showFollowUps,
    onPickFollowUp,
    siteUrl,
    localePrefix,
    minHeight,
    actions,
    endNote,
}: AssistantMessageProps) {
    const t = useTranslations('widgets.agent-chat');
    // 끊긴 답을 다시 불러오는 동안도 쓰는 중과 같은 모양이다(생각 중 점, 동작 버튼 숨김).
    const isStreaming = m.status === 'streaming' || m.status === 'resuming';
    const body = m.content;
    const Chart = useContext(ChatChartSlot);
    const charts = useMemo(() => messageCharts(m.tools), [m.tools]);
    const proposals = useMemo(() => messageProposals(m.tools), [m.tools]);
    const marketLinks = useMemo(
        () => messageMarketLinks(m.tools, body),
        [m.tools, body]
    );
    // "애플 (AAPL) 일봉" — 차트 상단 띠의 캡션이자 "분석해 줘" 칩의 주어다.
    const barKinds = useMemo<Record<ChatChartTimeframe, string>>(
        () => ({
            '5Min': t('MessageList.barKind5Min'),
            '15Min': t('MessageList.barKind15Min'),
            '30Min': t('MessageList.barKind30Min'),
            '1Hour': t('MessageList.barKind1Hour'),
            '4Hour': t('MessageList.barKind4Hour'),
            '1Day': t('MessageList.barKind1Day'),
            '1Week': t('MessageList.barKind1Week'),
            '1Month': t('MessageList.barKind1Month'),
        }),
        [t]
    );
    const captionOf = (block: ChatChartBlock): string =>
        t('MessageList.chartCaption', {
            symbol: chartSymbolLabel(block.symbol, symbolLabels),
            kind: barKinds[block.timeframe],
        });
    const statusNote: Partial<Record<AgentUiMessage['status'], ReactNode>> = {
        resuming: (
            <p className="mt-2 text-xs text-secondary-400">
                {t('MessageList.resuming')}
            </p>
        ),
        aborted: (
            <p className="mt-2 text-xs text-secondary-400">
                {t('MessageList.96adfe')}
            </p>
        ),
        error: (
            <p className="mt-2 text-xs text-ui-danger-text">
                {t('MessageList.afd172')}
            </p>
        ),
    };
    const analysis = runningAnalysis(m.tools);
    // 본문 우선순위: 받은 답 → 재작성 중인 초안(흐리게) → 생각 중 점 → 없음.
    const renderBody = (): ReactNode => {
        if (body) return <AgentMarkdown>{body}</AgentMarkdown>;
        if (!isStreaming) return null;
        if (!m.draft)
            return (
                <>
                    {analysis !== undefined && (
                        <MakingAnalysis
                            analysis={analysis}
                            charts={charts}
                            symbolLabels={symbolLabels}
                        />
                    )}
                    <Thinking label={t('MessageList.generating')} />
                </>
            );
        return (
            <div>
                <p className="mb-2 text-xs text-secondary-400">
                    {t('MessageList.redrafting')}
                </p>
                <div className="text-secondary-400">
                    <AgentMarkdown>{m.draft}</AgentMarkdown>
                </div>
            </div>
        );
    };
    return (
        <article
            data-role="assistant"
            style={minHeight === undefined ? undefined : { minHeight }}
            className="group flex flex-col"
        >
            <div className="flex items-start gap-3">
                <SiglensMark className="mt-0.5" />
                <div className="min-w-0 flex-1 text-[15px] leading-7 break-words text-secondary-100">
                    <div aria-live={isStreaming ? 'polite' : undefined}>
                        <ToolActivity tools={m.tools} />
                        {renderBody()}
                        {statusNote[m.status] ?? null}
                        {m.truncated ? (
                            <p className="mt-2 text-xs text-ui-warning-text">
                                {t('MessageList.259976')}
                            </p>
                        ) : null}
                    </div>
                    {/* 차트는 본문 아래, 실시간 낭독 영역 밖에 둔다 — 블록은 도구가 끝난 뒤 봉 조회를 거쳐 오므로
                        본문 위에 두면 읽던 글이 차트 높이만큼 밀리고, 낭독 영역 안이면 차트 메뉴 글이 읽힌다. */}
                    {Chart === null
                        ? null
                        : charts.map(c => (
                              <Chart
                                  key={c.key}
                                  block={c.block}
                                  caption={drawableBlockCaption(
                                      c.block,
                                      captionOf
                                  )}
                              />
                          ))}
                    {/* 가격대 알림 제안 카드는 답이 끝난 뒤 본문·차트 아래에 둔다 — 도구가 끝난 순간부터 보이면 아직 쓰이는 문장 위에 버튼이 먼저 뜬다. */}
                    {isStreaming
                        ? null
                        : proposals.map(block => (
                              <PriceAlertProposalCard
                                  key={block.proposal.proposalId}
                                  block={block}
                                  siteUrl={siteUrl}
                                  localePrefix={localePrefix}
                              />
                          ))}
                    {!isStreaming && body ? (
                        <RelatedPages
                            pages={relatedPages}
                            labels={symbolLabels}
                            siteUrl={siteUrl}
                            localePrefix={localePrefix}
                        />
                    ) : null}
                    {!isStreaming && body && marketLinks !== null ? (
                        <MarketLinks links={marketLinks} />
                    ) : null}
                    {showFollowUps ? (
                        <FollowUps
                            items={chartAnalysisFollowUps({
                                charts,
                                captionOf,
                                chipText: caption =>
                                    t('MessageList.analyzeChartChip', {
                                        caption,
                                    }),
                                modelItems: m.followUps ?? [],
                            })}
                            onPick={onPickFollowUp}
                        />
                    ) : null}
                </div>
            </div>
            {actions}
            {endNote}
        </article>
    );
}
