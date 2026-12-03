const { marker, headerProps } = vi.hoisted(() => ({
    marker:
        (name: string) =>
        ({ children }: { children?: React.ReactNode }) =>
            React.createElement('div', { 'data-chrome': name }, children),
    headerProps: [] as Array<Record<string, unknown>>,
}));

vi.mock('@/app/_components/AuthSessionHeaderClient', () => ({
    AuthSessionHeaderClient: (props: Record<string, unknown>) => {
        headerProps.push(props);
        return marker('header')({});
    },
}));
vi.mock('@/app/_components/RoutePendingSlot', () => ({
    RoutePendingSlot: marker('route-pending'),
}));
vi.mock('@/app/providers', () => ({ ReactQueryProvider: marker('query') }));
vi.mock('@/widgets/layout/Footer', () => ({ Footer: marker('footer') }));
vi.mock('@/widgets/notice-popup/ui/NoticePopupLoader', () => ({
    NoticePopupLoader: marker('notice'),
}));
vi.mock('@/features/pwa-install/ui/PwaBanner', () => ({
    PwaBanner: marker('pwa'),
}));
vi.mock('@/features/watchlist/ui/WatchlistMergeHost', () => ({
    WatchlistMergeHost: marker('watchlist-merge'),
}));
vi.mock('@/features/analysis-rate-limit/ui/AnalysisRateLimitModalHost', () => ({
    AnalysisRateLimitModalHost: marker('rate-limit'),
}));
vi.mock('@/features/email-report-nudge/ui/EmailReportNudgeHost', () => ({
    EmailReportNudgeHost: marker('email-nudge'),
}));
vi.mock('@/features/voc-prompt/ui/VocPromptHost', () => ({
    VocPromptHost: marker('voc-prompt'),
}));
vi.mock('@/features/visitor-ping/ui/VisitorPing', () => ({
    VisitorPing: marker('visitor-ping'),
}));
vi.mock('@/features/visitor-ping/ui/FunnelSignupPing', () => ({
    FunnelSignupPing: marker('funnel-ping'),
}));
vi.mock('@/features/ticker-search/model/SearchOverlayContext', () => ({
    SearchOverlayProvider: marker('search-overlay'),
}));
vi.mock('@/shared/model/NavigationPendingContext', () => ({
    NavigationPendingProvider: marker('navigation-pending'),
}));
vi.mock('@/shared/ui/ToastProvider', () => ({
    ToastProvider: marker('toast'),
}));

import { render, screen } from '@testing-library/react';
import { useLocale, useMessages } from 'next-intl';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { SiteChrome } from '@/app/_components/SiteChrome';
import { useCurrentLocale } from '@/shared/i18n/LocaleContext';

function LocaleProbe() {
    return (
        <>
            <span>app-locale:{useCurrentLocale()}</span>
            <span>intl-locale:{useLocale()}</span>
            <span>namespaces:{Object.keys(useMessages()).join(',')}</span>
        </>
    );
}

function chromeOrder(container: HTMLElement): string[] {
    return [...container.querySelectorAll('[data-chrome]')].map(
        element => element.getAttribute('data-chrome') ?? ''
    );
}

describe('SiteChrome', () => {
    it('페이지를 헤더 뒤·푸터 앞의 라우트 전환 슬롯 안에 그린다', () => {
        const { container } = render(
            <SiteChrome locale="ko" messages={{}}>
                <p>page body</p>
            </SiteChrome>
        );

        const order = chromeOrder(container);
        expect(order.indexOf('header')).toBeLessThan(
            order.indexOf('route-pending')
        );
        expect(order.indexOf('route-pending')).toBeLessThan(
            order.indexOf('footer')
        );
        expect(
            container.querySelector('[data-chrome="route-pending"]')
        ).toContainElement(screen.getByText('page body'));
    });

    it('받은 로케일·메시지를 번역 프로바이더에, 로케일을 LocaleProvider에 넘긴다', () => {
        render(
            <SiteChrome locale="en" messages={{ widgets: {}, shared: {} }}>
                <LocaleProbe />
            </SiteChrome>
        );

        expect(screen.getByText('app-locale:en')).toBeInTheDocument();
        expect(screen.getByText('intl-locale:en')).toBeInTheDocument();
        expect(
            screen.getByText('namespaces:widgets,shared')
        ).toBeInTheDocument();
    });

    /**
     * 운영 실측(2026-12-03): 메인 호스트 헤더가 sticky로 붙지 않던 것을 고치며 폰에서는 ai 호스트처럼
     * 아래로 스크롤하는 동안 헤더를 숨긴다. 데스크톱 고정은 `useHideOnScrollDown`의 `lg` 게이트가 맡는다.
     */
    it('헤더에 폰 스크롤 숨김(hideOnScrollDown)을 켠다', () => {
        headerProps.length = 0;
        render(
            <SiteChrome locale="ko" messages={{}}>
                {null}
            </SiteChrome>
        );

        expect(headerProps).toHaveLength(1);
        expect(headerProps[0]).toMatchObject({ hideOnScrollDown: true });
        expect(headerProps[0]).not.toHaveProperty('authReturn');
    });

    it('루트 호스트(비콘·배너·모달)를 모두 한 번씩 싣는다', () => {
        const { container } = render(
            <SiteChrome locale="ko" messages={{}}>
                {null}
            </SiteChrome>
        );

        expect(chromeOrder(container)).toEqual([
            'query',
            'navigation-pending',
            'toast',
            'search-overlay',
            'visitor-ping',
            'funnel-ping',
            'pwa',
            'notice',
            'rate-limit',
            'email-nudge',
            'voc-prompt',
            'watchlist-merge',
            'header',
            'route-pending',
            'footer',
        ]);
    });
});
