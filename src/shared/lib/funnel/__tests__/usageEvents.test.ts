// @vitest-environment jsdom
const { track } = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock('@/shared/lib/funnel/trackFunnelEvent', () => ({
    trackFunnelEvent: track,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PRIVACY_POLICY_V19_EFFECTIVE_AT } from '@/shared/config/privacyPolicyV19';
import {
    isEventRecordable,
    isUsageEventsEffective,
    trackPathClick,
} from '@/shared/lib/funnel/usageEvents';

const EFFECTIVE = Date.parse(PRIVACY_POLICY_V19_EFFECTIVE_AT);
const AFTER = EFFECTIVE + 1;

/** 묶음(`area`) 안에 링크 하나와 링크가 아닌 글자 하나를 둔다. */
function buildArea() {
    const area = document.createElement('div');
    area.innerHTML =
        '<a href="/AAPL"><span data-label>애플</span></a><p data-text>설명</p><a data-no-href>이름만</a>';
    document.body.append(area);
    const pick = (selector: string): Element => {
        const element = area.querySelector(selector);
        if (element === null) throw new Error(`missing ${selector}`);
        return element;
    };
    return {
        area,
        label: pick('[data-label]'),
        text: pick('[data-text]'),
        anchorWithoutHref: pick('[data-no-href]'),
    };
}

describe('isUsageEventsEffective', () => {
    it('방침 v19 시행 시각부터 참이다', () => {
        expect(isUsageEventsEffective(EFFECTIVE - 1)).toBe(false);
        expect(isUsageEventsEffective(EFFECTIVE)).toBe(true);
    });
});

describe('isEventRecordable', () => {
    const before = Date.parse('2026-12-22T14:59:59.999Z');
    const at = Date.parse('2026-12-22T15:00:00.000Z');

    it('v19 이용 행태 이벤트는 시행 시각부터만 기록할 수 있다', () => {
        expect(isEventRecordable('analysis_seen', before)).toBe(false);
        expect(isEventRecordable('path_clicked', before)).toBe(false);
        expect(isEventRecordable('analysis_seen', at)).toBe(true);
        expect(isEventRecordable('path_clicked', at)).toBe(true);
    });

    it('그 전부터 있던 퍼널 이벤트는 날짜와 상관없이 기록한다', () => {
        expect(isEventRecordable('gate_clicked', before)).toBe(true);
        expect(isEventRecordable('meter_shown', before)).toBe(true);
    });
});

describe('trackPathClick', () => {
    beforeEach(() => {
        track.mockReset();
        document.body.innerHTML = '';
    });

    it('묶음 안 링크를 사람이 누르면 path_clicked를 보낸다(링크 안 글자를 눌러도 링크다)', () => {
        const { area, label } = buildArea();

        trackPathClick(
            'guide_symbol',
            { isTrusted: true, target: label, currentTarget: area },
            AFTER
        );

        expect(track).toHaveBeenCalledTimes(1);
        expect(track).toHaveBeenCalledWith('path_clicked', {
            path: 'guide_symbol',
        });
    });

    it('스크립트가 만든 클릭(isTrusted=false)은 버린다', () => {
        const { area, label } = buildArea();

        trackPathClick(
            'guide_symbol',
            { isTrusted: false, target: label, currentTarget: area },
            AFTER
        );

        expect(track).not.toHaveBeenCalled();
    });

    it('링크가 아닌 곳이나 href 없는 a를 누른 클릭은 세지 않는다', () => {
        const { area, text, anchorWithoutHref } = buildArea();

        for (const target of [text, anchorWithoutHref, area])
            trackPathClick(
                'guide_symbol',
                { isTrusted: true, target, currentTarget: area },
                AFTER
            );

        expect(track).not.toHaveBeenCalled();
    });

    it('대상이 요소가 아니거나(null·글자 노드) 리스너 요소가 없으면 던지지 않고 세지 않는다', () => {
        const { area, label } = buildArea();
        const textNode = label.firstChild;

        for (const [target, currentTarget] of [
            [null, area],
            [textNode, area],
            [label, null],
        ] as const)
            expect(() =>
                trackPathClick(
                    'guide_symbol',
                    { isTrusted: true, target, currentTarget },
                    AFTER
                )
            ).not.toThrow();

        expect(textNode).toBeInstanceOf(Text);
        expect(track).not.toHaveBeenCalled();
    });

    it('묶음 밖의 링크(바깥을 감싼 a)는 세지 않는다', () => {
        const outer = document.createElement('a');
        outer.href = '/outer';
        const area = document.createElement('div');
        const text = document.createElement('span');
        area.append(text);
        outer.append(area);
        document.body.append(outer);

        trackPathClick(
            'symbol_ai',
            { isTrusted: true, target: text, currentTarget: area },
            AFTER
        );

        expect(track).not.toHaveBeenCalled();
    });

    it('링크에 직접 단 onClick(currentTarget이 링크 자신)도 센다', () => {
        const { label } = buildArea();
        const link = label.closest('a');

        trackPathClick(
            'chart_overall',
            { isTrusted: true, target: label, currentTarget: link },
            AFTER
        );

        expect(track).toHaveBeenCalledWith('path_clicked', {
            path: 'chart_overall',
        });
    });

    it('방침 v19 시행 전에는 보내지 않는다', () => {
        const { area, label } = buildArea();

        trackPathClick(
            'tab_chart',
            { isTrusted: true, target: label, currentTarget: area },
            EFFECTIVE - 1
        );

        expect(track).not.toHaveBeenCalled();
    });
});
