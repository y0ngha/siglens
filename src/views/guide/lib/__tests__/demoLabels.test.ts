import { describe, expect, it } from 'vitest';
import en from '../../../../../messages/en.json';
import ko from '../../../../../messages/ko.json';
import { CANDLESTICK_DEMOS } from '../../demos/candlesticks';
import { CHART_PATTERN_DEMOS } from '../../demos/chartPatterns';
import { INDICATOR_DEMOS } from '../../demos/indicators';
import { STRATEGY_DEMOS } from '../../demos/strategies';
import type { GuideDemo } from '../../demos/types';
import { DEMO_LABEL_KEYS, localizeDemoLabels } from '../demoLabels';

const KO = ko.views.guide.demoLabel as Record<string, string>;

const koTranslate = (label: string): string => {
    const key = DEMO_LABEL_KEYS[label];
    return key !== undefined && key in KO ? KO[key] : label;
};

const DEMO: GuideDemo = {
    bars: [{ time: 0, open: 1, high: 2, low: 0.5, close: 1.5 }],
    overlays: [
        {
            kind: 'marker',
            i: 0,
            position: 'above',
            label: 'Open',
            tone: 'neutral',
        },
        { kind: 'zone', fromIndex: 0, toIndex: 0, low: 1, high: 2 },
        { kind: 'level', price: 1, label: 'POC' },
    ],
    panes: [
        {
            label: 'Stochastic',
            lines: [{ values: [1], label: '%K' }],
            levels: [{ value: 80 }, { value: 20, label: 'Back below' }],
        },
    ],
};

describe('localizeDemoLabels', () => {
    it('표에 있는 라벨만 로케일 문구로 바꾸고 기술 기호와 값은 그대로 둔다', () => {
        const out = localizeDemoLabels(DEMO, koTranslate);

        expect(out.overlays?.[0]).toMatchObject({ label: '시가' });
        expect(out.overlays?.[1]).toEqual(DEMO.overlays?.[1]);
        expect(out.overlays?.[2]).toMatchObject({ label: 'POC' });
        expect(out.panes?.[0]).toMatchObject({
            label: '스토캐스틱',
            lines: [{ values: [1], label: '%K' }],
            levels: [{ value: 80 }, { value: 20, label: '다시 아래로' }],
        });
        expect(out.bars).toBe(DEMO.bars);
    });

    it('표의 키는 모두 ko·en 카탈로그에 있고 en 문구는 원문과 같다', () => {
        const EN = en.views.guide.demoLabel as Record<string, string>;
        for (const [label, key] of Object.entries(DEMO_LABEL_KEYS)) {
            expect(KO[key], key).toBeTruthy();
            expect(EN[key], key).toBe(label);
        }
    });

    it('ko로 바꾼 시연 라벨에는 표에 있는 영어 단어가 남지 않는다', () => {
        const mapped = new Set(Object.keys(DEMO_LABEL_KEYS));
        const leftovers = [
            CANDLESTICK_DEMOS,
            CHART_PATTERN_DEMOS,
            INDICATOR_DEMOS,
            STRATEGY_DEMOS,
        ]
            .flatMap(byCategory => Object.values(byCategory))
            .flatMap(build => {
                const demo = localizeDemoLabels(build(), koTranslate);
                return [
                    ...(demo.overlays ?? []).map(o => o.label),
                    ...(demo.panes ?? []).flatMap(p => [
                        p.label,
                        ...(p.lines ?? []).map(l => l.label),
                    ]),
                ];
            })
            .filter(
                (label): label is string =>
                    label !== undefined && mapped.has(label)
            );
        expect(leftovers).toEqual([]);
    });
});
