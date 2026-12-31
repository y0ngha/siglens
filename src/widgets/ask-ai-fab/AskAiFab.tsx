/**
 * 오른쪽 아래에 떠 있는 "AI에게 묻기" 링크(`/[symbol]/*`·차트 가이드 항목).
 *
 * 차트 탭에서는 `AskAiInlineLink`가 패널 본문에 있으므로 이 버튼은 숨겨진다
 * (`globals.css`의 `[data-ask-ai-inline]` 규칙). `lg` 이상에서는 헤더에 같은 이름의 버튼이 늘 보이므로 숨고, 보던 탭에
 * 맞는 질문은 그 버튼이 이어받는다(`askAiTargetStore`).
 */
import { getTranslations } from 'next-intl/server';
import { aiAskUrl } from '@/shared/config/aiHost';
import { cn } from '@/shared/lib/cn';
import { AiSparkIcon } from '@/shared/ui/AiSparkIcon';
import { FunnelPathArea } from '@/shared/ui/FunnelPathArea';
import { AskAiFabLink } from './ui/AskAiFabLink';
import {
    askAiSubject,
    resolveAskAiPrefill,
    type AskAiFabSource,
    type AskAiTab,
} from './utils/askAiPrefill';

/** 프리필 질문의 출처(`AskAiFabSource`)에 링크 대상 로케일을 더한 props. */
type AskAiFabProps = AskAiFabSource & {
    /** `aiAskUrl`에 넘길 로케일 접두 경로(`localePath(locale, '/')`). */
    localePrefix: string;
    /**
     * `sm` 미만에서 아이콘만 그린다(44×44). 글을 읽는 화면(가이드)에서는 글자 알약(127px)이 본문 끝줄을
     * 가린다. 이름은 `sr-only`로 남아 보조기술에는 그대로 읽힌다.
     */
    iconOnlyOnMobile?: boolean;
};

/*
 * 위치·z-index — `SearchOverlay`의 `z-70`은 이 FAB(`z-60`)보다 위에 뜨려고 고른 값이라
 * z-index를 올리면 검색 오버레이를 덮는다. 이 버튼이 보이는 화면에는 PWA 설치 배너가
 * 뜨지 않으므로(`globals.css`) 배너를 피해 위치를 들어 올리지 않는다.
 * 앱은 `viewportFit: 'cover'`라 가로 모드 노치·하단 홈 인디케이터를 env()로 비운다.
 */
const FAB_POSITION =
    'fixed right-[max(1rem,env(safe-area-inset-right))] bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-60 md:right-[max(1.5rem,env(safe-area-inset-right))] md:bottom-6';
const FAB_SHAPE =
    'inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium shadow-lg lg:hidden';
/*
 * 채움(primary) 면이 아니라 중립 면 + 컨트롤 경계다. 이 버튼은 다른 서비스(ai.siglens.io)로 나가는 보조 출구인데,
 * 채움이면 어느 화면에서든 가장 눈에 띄는 버튼이 되어 그 화면의 주 행동(분석 보기, 종목 등록)을 가렸다
 * (DESIGN.md#DS-20 "채움은 한 화면에 하나"). AI라는 단서는 아이콘의 primary 색이 맡는다.
 * 떠 있는 면이라 아래 글자와 겹쳐도 읽히게 불투명 `secondary-800`을 쓴다.
 */
const FAB_COLOUR =
    'border border-border-control bg-secondary-800 text-secondary-100 transition-colors hover:bg-secondary-700';
/*
 * 링이 버튼 경계와 붙어 보이지 않게 페이지 배경색 간격(`ring-offset`)을 둔다.
 */
const FAB_FOCUS =
    'focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:ring-offset-secondary-900 focus-visible:outline-none';

const FAB_CLASS_NAME = cn(FAB_POSITION, FAB_SHAPE, FAB_COLOUR, FAB_FOCUS);
/** `iconOnlyOnMobile`: `sm` 미만에서 원형 44px, 그 이상에서 기본 알약. */
const FAB_ICON_ONLY_MOBILE = 'max-sm:size-11 max-sm:justify-center max-sm:px-0';
const LABEL_ICON_ONLY_MOBILE = 'max-sm:sr-only';

/**
 * `ai.siglens.io`로 질문을 실어 새 탭에서 여는 플로팅 링크.
 *
 * 패널을 열지 않는다. 사용자가 누를 때만 열리는 링크라 `ask=1`을 붙여, 도착한 AI 화면이 그 질문을 바로
 * 보낸다(`aiAskUrl`의 `sendOnArrival`). 질문 문장은 서버에서 번역해 넘기고, 지금 탭에 맞는 대상을 고르는
 * 일만 클라이언트 조각(`AskAiFabLink`)이 한다.
 *
 * 라벨은 모든 폭에서 짧은 "AI에게 묻기" 하나다(차트의 AI 링크, 질문 칩과 같은 이름). 가운데 열(`max-w-5xl`)이
 * 좁은 화면에서도 본문 오른쪽 끝과 겹치지 않는다.
 *
 * 접근성 이름은 보이는 라벨 + 숨긴 "(새 탭)" 안내로 만든다. `aria-label`로 다른 문구를 못박으면 보이는
 * 글자가 이름에 들어가지 않아 음성 제어("AI에게 묻기 누르기")가 링크를 찾지 못한다.
 */
export async function AskAiFab(props: AskAiFabProps) {
    const t = await getTranslations('widgets.ask-ai-fab');
    const subjectOf = (name: string, ticker: string) =>
        askAiSubject(name, ticker, values => t('nameWithTicker', values));
    const prefill = resolveAskAiPrefill(props, (name, ticker) =>
        t('question', { name: subjectOf(name, ticker) })
    );
    // 종목 페이지(`name`)는 탭마다 묻는 것이 다르다 — 뉴스 탭이면 뉴스를, 재무제표 탭이면 재무를 묻는다.
    // 키를 리터럴로 적는다(extract.mjs가 정적으로 수집한다).
    const name =
        props.name === undefined
            ? undefined
            : subjectOf(props.name, props.ticker);
    const ask = (question: string) =>
        aiAskUrl(props.localePrefix, question, { sendOnArrival: true });
    const hrefByTab: Partial<Record<AskAiTab, string>> | undefined =
        name === undefined
            ? undefined
            : {
                  news: ask(t('tabQuestion.news', { name })),
                  fundamental: ask(t('tabQuestion.fundamental', { name })),
                  financials: ask(t('tabQuestion.financials', { name })),
                  congress: ask(t('tabQuestion.congress', { name })),
                  flows: ask(t('tabQuestion.flows', { name })),
                  options: ask(t('tabQuestion.options', { name })),
                  'fear-greed': ask(t('tabQuestion.fearGreed', { name })),
              };

    const link = (
        <AskAiFabLink
            href={ask(prefill)}
            hrefByTab={hrefByTab}
            path={name === undefined ? undefined : 'symbol_ai'}
            className={cn(
                FAB_CLASS_NAME,
                props.iconOnlyOnMobile && FAB_ICON_ONLY_MOBILE
            )}
        >
            <span className="text-primary-400">
                <AiSparkIcon />
            </span>
            <span
                className={
                    props.iconOnlyOnMobile ? LABEL_ICON_ONLY_MOBILE : undefined
                }
            >
                {t('label')}
            </span>
            {/* 공백을 두어 이름이 "…묻기 (새 탭)"으로 띄어 읽히게 한다(sr-only 조각은 붙어 이어진다). */}
            <span className="sr-only"> {t('newTab')}</span>
        </AskAiFabLink>
    );
    // 종목 화면(`name`)의 버튼만 `symbol_ai`로 센다. 가이드의 같은 버튼은 종목 화면에서 AI로 넘어간 이동이 아니다.
    return name === undefined ? (
        link
    ) : (
        <FunnelPathArea path="symbol_ai">{link}</FunnelPathArea>
    );
}
