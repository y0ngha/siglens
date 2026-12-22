'use client';

import { useTranslations } from 'next-intl';
import { GUIDE_PATH } from '@/shared/lib/guidePaths';
import { isMarketSectionPath, isPathWithin } from '../utils/navActiveState';

export interface HeaderNavLinkItem {
    readonly key: 'market' | 'signals' | 'guide';
    readonly href: string;
    readonly label: string;
    readonly active: boolean;
}

/**
 * 헤더와 모바일 드로어가 같은 순서로 그리는 1단 링크(시장, 신호 종목, 가이드).
 *
 * 드롭다운을 두지 않는다. 시장 구역 안의 이동(시황, 주요 이슈, 뉴스, 경제, 공포 탐욕, 지역)은 시장 화면 위의 구역
 * 줄이 맡고, 헤더는 그 구역 전체를 "시장" 하나로 켠다. 지역 허브와 미국 뉴스 카테고리(`/news/<slug>`)로 가는 전 페이지
 * 앵커는 푸터 사이트맵이 싣는다(`utils/footerColumns`의 `newsCategoryLinks`).
 *
 * 두 표면이 목록을 각자 적으면 한쪽만 갱신되므로 여기 한 곳에서 만든다. 라벨 키는 모두 문자열 리터럴로 부른다
 * (추출기가 키 단위로 본다).
 */
export function useHeaderNavLinks(
    pathname: string | null
): readonly HeaderNavLinkItem[] {
    const t = useTranslations('widgets.layout');
    return [
        {
            key: 'market',
            href: '/market',
            label: t('HeaderNav.market'),
            active: isMarketSectionPath(pathname),
        },
        {
            key: 'signals',
            // 시장 화면의 오늘 신호 종목 구역(`MARKET_SECTION_IDS.signals`, 테스트가 두 값을 맞춘다). 신호 이름 묶음이 아니라
            // 종목이 바로 보이는 자리다. 같은 화면의 한 구역이라 따로 켜지 않는다 — "시장"이 이미 켜져 있고, 해시는 서버가 몰라
            // 켜도 첫 페인트와 어긋난다.
            href: '/market#market-signals',
            label: t('HeaderNav.signals'),
            active: false,
        },
        {
            key: 'guide',
            href: GUIDE_PATH,
            label: t('HeaderNav.guideLink'),
            active: isPathWithin(GUIDE_PATH, pathname),
        },
    ];
}
