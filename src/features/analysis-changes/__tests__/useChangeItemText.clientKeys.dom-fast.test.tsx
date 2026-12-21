/**
 * 종목 화면 클라이언트가 받는 번역(`messages/_meta/clientKeys.json`의 `[symbol]/(page)` 묶음)만으로
 * "달라진 점" 문장을 전부 만들 수 있어야 한다. 3단계 이상 중첩 키는 추출기가 따로 기록해 묶음에서 빠지기 쉬워,
 * 빠지면 새 신호 줄만 MISSING_MESSAGE가 된다.
 */
import { renderHook } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import type { ChatChangeItem } from '@/entities/chat-conversation/types';
import { LocaleProvider } from '@/shared/i18n/LocaleContext';
import { isRecord } from '@/shared/lib/isRecord';
import { MESSAGE_CATALOGS } from '@/shared/test-utils/messageCatalogs';
import clientKeys from '../../../../messages/_meta/clientKeys.json';
import { useChangeItemText } from '../hooks/useChangeItemText';

const GROUP = '[symbol]/(page)';

/** 점으로 이은 키 목록만 남긴 카탈로그 — 클라이언트로 가는 메시지와 같은 모양이다. */
function pick(
    catalog: unknown,
    keys: readonly string[]
): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const key of keys) {
        const parts = key.split('.');
        let source: unknown = catalog;
        for (const part of parts)
            source = isRecord(source) ? source[part] : undefined;
        if (source === undefined) continue;
        let target = out;
        for (const part of parts.slice(0, -1)) {
            const next = target[part];
            target = isRecord(next) ? next : (target[part] = {});
        }
        target[parts[parts.length - 1] as string] = source;
    }
    return out;
}

const ITEMS: readonly ChatChangeItem[] = [
    { kind: 'trend', from: 'bullish', to: 'bearish', date: '2026-12-10' },
    { kind: 'signal', type: 'golden_cross', date: '2026-12-10' },
    {
        kind: 'level',
        side: 'support',
        direction: 'down',
        price: 100,
        close: 99,
        date: '2026-12-10',
    },
    {
        kind: 'level',
        side: 'resistance',
        direction: 'up',
        price: 100,
        close: 101,
        date: '2026-12-10',
    },
    {
        kind: 'plan',
        position: 'in_zone',
        zoneLow: 90,
        zoneHigh: 95,
        date: '2026-12-10',
    },
    { kind: 'plan_stopped', stop: 90, date: '2026-12-10' },
    { kind: 'plan_no_setup', date: '2026-12-10' },
];

describe('useChangeItemText: 종목 화면 클라이언트 번역 묶음', () => {
    const group = (
        clientKeys.routes as Record<string, { keys: string[] } | undefined>
    )[GROUP];

    it('묶음이 있다', () => {
        expect(group).toBeDefined();
    });

    it.each(ITEMS.map(item => [item.kind, item] as const))(
        '%s 줄이 묶음의 메시지만으로 만들어진다(누락이면 던진다)',
        (_kind, item) => {
            const messages = pick(MESSAGE_CATALOGS.ko, group?.keys ?? []);
            const wrapper = ({ children }: { children: ReactNode }) => (
                <LocaleProvider locale="ko">
                    <NextIntlClientProvider
                        locale="ko"
                        messages={messages}
                        timeZone="Asia/Seoul"
                        onError={error => {
                            throw error;
                        }}
                    >
                        {children}
                    </NextIntlClientProvider>
                </LocaleProvider>
            );
            const { result } = renderHook(
                () =>
                    useChangeItemText(
                        { marketProfile: 'us-equity' },
                        new Date('2026-12-20T00:00:00Z')
                    ),
                { wrapper }
            );

            expect(result.current.lineFor(item).length).toBeGreaterThan(0);
        }
    );
});
