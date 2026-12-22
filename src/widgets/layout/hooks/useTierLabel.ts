import type { Tier } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';

/**
 * 회원 등급의 표시 이름(회원 메뉴와 아바타 버튼의 접근 이름). 계정 화면(`app.account.page.tier*`)과 같은 말을 쓴다.
 * 세 키를 리터럴로 부른다 — 변수로 부르면 추출기가 키를 지우거나 네임스페이스를 통째로 싣는다(I18N.md#I18-18).
 */
export function useTierLabel(tier: Tier): string {
    const t = useTranslations('widgets.layout');
    const labels: Record<Tier, string> = {
        free: t('HeaderUserMenu.tierFree'),
        member: t('HeaderUserMenu.tierMember'),
        pro: t('HeaderUserMenu.tierPro'),
    };
    return labels[tier];
}
