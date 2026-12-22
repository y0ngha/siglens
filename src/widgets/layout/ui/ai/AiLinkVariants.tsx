/**
 * ai.siglens.io 진입 링크의 네 가지 모양. 목적지·이름 계산은 `AiNavLink`가 맡고 여기는 그리기만 한다.
 */
import { useTranslations } from 'next-intl';
import type { AskAiTarget } from '@/shared/lib/askAiTargetStore';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { trackPathClick } from '@/shared/lib/funnel/usageEvents';
import { AiSparkIcon } from '@/shared/ui/AiSparkIcon';
import { BetaBadge } from '@/shared/ui/BetaBadge';

export interface AiLinkProps {
    readonly href: string;
    readonly brandLabel: string;
    readonly onAiHost: boolean;
    readonly className?: string;
}

/** 푸터 사이트맵 행의 평문 링크. 보이는 글자가 곧 제품명이라 `aria-label`을 덮어쓰지 않는다. */
export function AiTextLink({
    href,
    brandLabel,
    onAiHost,
    className,
}: AiLinkProps) {
    return (
        <a
            href={href}
            translate="no"
            aria-current={onAiHost ? 'page' : undefined}
            className={className}
        >
            {brandLabel}
        </a>
    );
}

/**
 * 로고 락업의 "AI" 반쪽. 보이는 건 "AI"와 Beta 태그뿐이라("SIGLENS"는 바로 옆 로고) 접근 가능한 이름은
 * 로케일의 제품명 + Beta다(ko `시그렌즈 AI Beta`, 그 밖 `SIGLENS AI Beta`, `brandLabel`). 이름이 보이는
 * 글자를 모두 포함해야 한다(WCAG 2.5.3) — 두 표기 모두 "AI"와 "Beta"를 담는다.
 */
export function AiWordmarkLink({
    href,
    brandLabel,
    onAiHost,
    className,
}: AiLinkProps) {
    return (
        <a
            href={href}
            translate="no"
            aria-label={`${brandLabel} Beta`}
            aria-current={onAiHost ? 'page' : undefined}
            className={cn(
                'inline-flex min-h-11 items-center gap-1.5 rounded px-1 font-mono text-sm font-semibold tracking-[0.15em] text-primary-400 uppercase hover:text-primary-300 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none',
                className
            )}
        >
            {/* 뒤의 공백 텍스트 노드는 화면에 그려지지 않는다(flex 컨테이너는 공백뿐인 텍스트를
                항목으로 만들지 않는다). 없으면 텍스트 내용이 `AIBeta`로 붙어, 접근성 검사기가
                "보이는 글자가 이름(`시그렌즈 AI Beta`)에 들어 있지 않다"로 판정한다(WCAG 2.5.3). */}
            AI{' '}
            {/* 375px 폰의 로그인 상태 ai 호스트 헤더에는 40px 여유가 없다. 그 폭에서는
                랜딩의 eyebrow와 입력창 안내가 Beta를 대신 알린다. */}
            {/* 메인 호스트 헤더는 이 워드마크를 그리지 않는다 — 그쪽의 AI 입구는 "AI에게 묻기" 버튼이다.
                `onAiHost`가 거짓인 분기는 단독 렌더(테스트)용으로만 남는다. */}
            <BetaBadge
                className={
                    onAiHost ? 'max-[399px]:hidden' : 'max-[22.5rem]:hidden'
                }
            />
        </a>
    );
}

/**
 * 헤더와 모바일 드로어의 "AI에게 묻기". 모든 화면에 나오는 자리라 채움이 아니라 테두리 버튼이다(UX.md#UX-2) —
 * 채우면 그 화면의 주 행동을 가린다. 보이는 글자가 곧 이름이라 `aria-label`을 덮어쓰지 않는다. 제품명이 아니라
 * 행동 문구라 번역 대상이다(`translate="no"`를 달지 않는다).
 *
 * 지금 화면에 맞는 질문(`asked`)이 있으면 새 탭에서 그 질문으로 연다 — 보던 종목 화면이 남는다(떠 있는 버튼과 같은 동작).
 */
export function AiAskLink({
    href,
    label,
    onAiHost,
    className,
    asked = null,
}: AiLinkProps & {
    readonly label: string;
    readonly asked?: AskAiTarget | null;
}) {
    const t = useTranslations('widgets.layout');
    const path = asked?.path;
    return (
        <a
            href={asked?.href ?? href}
            {...(asked !== null && {
                target: '_blank',
                // 질문 문구가 다른 URL이 종목마다 생긴다 — 크롤러가 따라가지 않게 한다.
                rel: 'nofollow noopener',
            })}
            onClick={
                path === undefined
                    ? undefined
                    : event => trackPathClick(path, event)
            }
            aria-current={onAiHost ? 'page' : undefined}
            className={cn(
                BUTTON_OUTLINE,
                'min-h-11 px-3 text-sm whitespace-nowrap',
                onAiHost && 'bg-secondary-800 text-secondary-100',
                className
            )}
        >
            {label}
            {asked !== null && (
                <span className="sr-only"> {t('HeaderNav.newTab')}</span>
            )}
        </a>
    );
}

/**
 * 모바일 헤더 줄의 아이콘만 있는 "AI에게 묻기". 메뉴를 열지 않고 한 번에 AI로 가는 입구라 글자 자리가 없다 —
 * 이름은 `aria-label`이 맡는다. 같은 줄의 내 종목 버튼과 같은 고스트 단(채움·테두리 없음)이고, 40px는 헤더 줄의
 * 40px 아이콘들(내 종목·아바타)과 맞춘 의도된 크기다. 헤더는 메인 호스트에서만 그려 현재 페이지 표시
 * (`aria-current`)가 필요 없으므로 `onAiHost`는 타입만 맞추고 쓰지 않는다.
 * `lg` 이상은 글자가 있는 테두리 버튼이 있어 호출부가 `lg:hidden`으로 숨긴다.
 */
export function AiIconLink({
    href,
    label,
    className,
}: AiLinkProps & { readonly label: string }) {
    return (
        <a
            href={href}
            aria-label={label}
            className={cn(
                'inline-flex size-10 shrink-0 touch-manipulation items-center justify-center rounded-lg text-secondary-300 transition-colors hover:bg-secondary-800 hover:text-secondary-100 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none',
                className
            )}
        >
            <AiSparkIcon />
        </a>
    );
}
