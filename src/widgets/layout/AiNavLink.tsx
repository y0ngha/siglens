'use client';

import { useTranslations } from 'next-intl';
import type { ComponentType } from 'react';
import { useAskAiTarget } from '@/shared/hooks/useAskAiTarget';
import { useAiNavLinkTarget } from './hooks/useAiNavLinkTarget';
import {
    AiAskLink,
    AiIconLink,
    AiTextLink,
    AiWordmarkLink,
    type AiLinkProps,
} from './ui/ai/AiLinkVariants';

interface Props {
    readonly className?: string;
    /**
     * `ask` — 헤더와 모바일 드로어의 "AI에게 묻기" 테두리 버튼. `icon` — 모바일 헤더 줄의 아이콘만 있는 고스트 링크(같은 목적지, 이름은 `askAi`). `wordmark` — ai 호스트 헤더 로고 락업의 "AI"
     * 반쪽(워드마크와 같은 mono/자간 문법, 브랜드 색). `text` — 푸터 사이트맵 행의 평문 링크(Beta 배지 없음).
     * `text`는 글자 라벨이라 ko에서 `시그렌즈 AI`를 읽고, 로고의 반쪽인 `wordmark`만 `SIGLENS AI`를 유지한다.
     */
    readonly variant?: 'ask' | 'icon' | 'wordmark' | 'text';
}

/** 제품명(`brandLabel`)을 그리는 모양들. `ask`·`icon`은 자기 행동 문구(`label`)를 따로 받아 아래 분기에서 그린다. */
const BRAND_VARIANT_LINK: Record<
    Exclude<NonNullable<Props['variant']>, 'ask' | 'icon'>,
    ComponentType<AiLinkProps>
> = {
    wordmark: AiWordmarkLink,
    text: AiTextLink,
};

/**
 * ai.siglens.io 진입 링크.
 *
 * 다른 오리진이라 `LocaleLink`의 클라이언트 라우팅이 할 일이 없으므로 일반 `<a>`다.
 * ai 호스트에서는 같은 헤더가 링크 기준(`useHrefBase() !== ''`)을 둔 채 렌더되며,
 * 그것으로 링크가 스스로를 현재 페이지로 표시한다.
 *
 * `ask`는 지금 화면이 올려 둔 대상이 있으면 그 질문으로 간다 — 종목의 뉴스 탭에서 누르면 그 종목의 뉴스를 묻는다
 * (`askAiTargetStore`). 모바일 헤더의 `icon`은 AI 첫 화면으로 간다. 같은 화면에 질문이 실린 버튼이 따로 떠 있다.
 */
export function AiNavLink({ className, variant = 'ask' }: Props) {
    const t = useTranslations('widgets.layout');
    const target = useAiNavLinkTarget();
    const asked = useAskAiTarget();
    if (variant === 'ask') {
        return (
            <AiAskLink
                {...target}
                label={t('HeaderNav.askAi')}
                asked={asked}
                className={className}
            />
        );
    }
    if (variant === 'icon') {
        return (
            <AiIconLink
                {...target}
                label={t('HeaderNav.askAi')}
                className={className}
            />
        );
    }
    const Link = BRAND_VARIANT_LINK[variant];
    return <Link {...target} className={className} />;
}
