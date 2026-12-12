import { SIGNAL_HUBS } from '@/entities/signal-history/lib/signalHubs';
import type { MailAlertItem, MailAlertTopic } from '../../model';
import {
    parseTopicInput,
    parseTopicsInput,
    rowToTopic,
    suppressionKey,
    topicKey,
    topicToRow,
} from '../topics';

describe('topicToRow / rowToTopic', () => {
    const topics: MailAlertTopic[] = [
        { kind: 'symbol', symbol: 'AAPL' },
        { kind: 'symbol', symbol: '005930.KS' },
        { kind: 'signal', signalType: 'golden_cross' },
        { kind: 'fear_greed', market: 'crypto' },
        { kind: 'symbol_fear_greed', symbol: 'NVDA' },
        { kind: 'symbol_fear_greed', symbol: '005930.KS' },
        { kind: 'market_wrap', market: 'us' },
    ];

    it.each(topics)('%o는 행으로 바꿨다 되돌려도 같다', topic => {
        expect(rowToTopic(topicToRow(topic))).toEqual(topic);
    });

    it('종류별로 key에 담는 값이 정해져 있다', () => {
        expect(topicToRow({ kind: 'symbol', symbol: 'AAPL' })).toEqual({
            kind: 'symbol',
            key: 'AAPL',
        });
        expect(
            topicToRow({ kind: 'signal', signalType: 'new_52w_high' })
        ).toEqual({ kind: 'signal', key: 'new_52w_high' });
        expect(topicToRow({ kind: 'fear_greed', market: 'us' })).toEqual({
            kind: 'fear_greed',
            key: 'us',
        });
        expect(
            topicToRow({ kind: 'symbol_fear_greed', symbol: 'NVDA' })
        ).toEqual({ kind: 'symbol_fear_greed', key: 'NVDA' });
        expect(topicToRow({ kind: 'market_wrap', market: 'us' })).toEqual({
            kind: 'market_wrap',
            key: 'us',
        });
    });

    it('아침 시장 요약 항목의 문자열 키는 market_wrap:us다', () => {
        expect(topicKey({ kind: 'market_wrap', market: 'us' })).toBe(
            'market_wrap:us'
        );
    });

    it('같은 종목의 추세·신호 항목과 공포 탐욕 항목은 서로 다른 항목이다', () => {
        expect(topicKey({ kind: 'symbol', symbol: 'NVDA' })).toBe(
            'symbol:NVDA'
        );
        expect(topicKey({ kind: 'symbol_fear_greed', symbol: 'NVDA' })).toBe(
            'symbol_fear_greed:NVDA'
        );
    });

    it('모르는 종류와 값은 null이다', () => {
        expect(rowToTopic({ kind: 'price_level', key: 'AAPL' })).toBeNull();
        expect(
            rowToTopic({ kind: 'signal', key: 'bollinger_squeeze' })
        ).toBeNull();
        expect(rowToTopic({ kind: 'fear_greed', key: 'eu' })).toBeNull();
        // 아침 시장 요약은 미국만 있다. 한국·크립토 키로 저장된 행은 읽지 않는다.
        expect(rowToTopic({ kind: 'market_wrap', key: 'kr' })).toBeNull();
        expect(rowToTopic({ kind: 'market_wrap', key: 'US' })).toBeNull();
    });

    it('정규형이 아닌 심볼 행(소문자·공백·잘못된 모양)은 null이다', () => {
        expect(rowToTopic({ kind: 'symbol', key: 'aapl' })).toBeNull();
        expect(rowToTopic({ kind: 'symbol', key: ' AAPL' })).toBeNull();
        expect(rowToTopic({ kind: 'symbol', key: '' })).toBeNull();
        expect(
            rowToTopic({ kind: 'symbol_fear_greed', key: 'nvda' })
        ).toBeNull();
        expect(rowToTopic({ kind: 'symbol_fear_greed', key: '' })).toBeNull();
    });
});

describe('parseTopicInput', () => {
    it('심볼은 공백을 지우고 대문자로 맞춘다', () => {
        expect(parseTopicInput({ kind: 'symbol', symbol: ' aapl ' })).toEqual({
            kind: 'symbol',
            symbol: 'AAPL',
        });
    });

    it('종목 공포 탐욕도 심볼을 같은 규칙으로 맞추고, 잘못된 심볼은 null이다', () => {
        expect(
            parseTopicInput({ kind: 'symbol_fear_greed', symbol: ' nvda ' })
        ).toEqual({ kind: 'symbol_fear_greed', symbol: 'NVDA' });
        expect(
            parseTopicInput({ kind: 'symbol_fear_greed', symbol: '??' })
        ).toBeNull();
        expect(parseTopicInput({ kind: 'symbol_fear_greed' })).toBeNull();
        // 시장 필드로는 읽지 않는다(시장 공포 탐욕과 필드가 다르다).
        expect(
            parseTopicInput({ kind: 'symbol_fear_greed', market: 'us' })
        ).toBeNull();
    });

    it('잘못된 모양의 심볼은 null이다', () => {
        expect(parseTopicInput({ kind: 'symbol', symbol: '??' })).toBeNull();
        expect(parseTopicInput({ kind: 'symbol' })).toBeNull();
        expect(parseTopicInput({ kind: 'symbol', symbol: 3 })).toBeNull();
    });

    it('신호 유형은 신호별 페이지가 여는 유형만 받는다', () => {
        expect(
            parseTopicInput({
                kind: 'signal',
                signalType: 'macd_bullish_cross',
            })
        ).toEqual({ kind: 'signal', signalType: 'macd_bullish_cross' });
        expect(
            parseTopicInput({ kind: 'signal', signalType: 'cci_oversold' })
        ).toBeNull();
        expect(parseTopicInput({ kind: 'signal' })).toBeNull();
    });

    it('아침 시장 요약은 market 필드의 us만 받는다', () => {
        expect(parseTopicInput({ kind: 'market_wrap', market: 'us' })).toEqual({
            kind: 'market_wrap',
            market: 'us',
        });
        expect(
            parseTopicInput({ kind: 'market_wrap', market: 'kr' })
        ).toBeNull();
        expect(parseTopicInput({ kind: 'market_wrap' })).toBeNull();
        // 심볼 필드로는 읽지 않는다.
        expect(
            parseTopicInput({ kind: 'market_wrap', symbol: 'AAPL' })
        ).toBeNull();
    });

    it('공포·탐욕 시장은 us, kr, crypto만 받는다', () => {
        expect(parseTopicInput({ kind: 'fear_greed', market: 'kr' })).toEqual({
            kind: 'fear_greed',
            market: 'kr',
        });
        expect(
            parseTopicInput({ kind: 'fear_greed', market: 'jp' })
        ).toBeNull();
        expect(parseTopicInput({ kind: 'fear_greed' })).toBeNull();
    });

    it('모르는 종류와 종류 없는 입력은 null이다', () => {
        expect(parseTopicInput({ kind: 'news', symbol: 'AAPL' })).toBeNull();
        expect(parseTopicInput({})).toBeNull();
    });

    it('FormData도 같은 규칙으로 읽는다', () => {
        const form = new FormData();
        form.set('kind', 'signal');
        form.set('signalType', 'death_cross');
        expect(parseTopicInput(form)).toEqual({
            kind: 'signal',
            signalType: 'death_cross',
        });
        const bad = new FormData();
        bad.set('kind', 'symbol');
        expect(parseTopicInput(bad)).toBeNull();
    });

    it('신호별 페이지가 여는 신호는 모두 받는다', () => {
        SIGNAL_HUBS.forEach(hub => {
            expect(
                parseTopicInput({ kind: 'signal', signalType: hub.signalType })
            ).toEqual({ kind: 'signal', signalType: hub.signalType });
        });
    });
});

describe('parseTopicsInput', () => {
    const US = { kind: 'fear_greed', market: 'us' } as const;
    const KR = { kind: 'fear_greed', market: 'kr' } as const;

    it('항목 하나는 parseTopicInput과 같고, 잘못된 입력은 빈 목록이다', () => {
        expect(parseTopicsInput({ kind: 'fear_greed', market: 'kr' })).toEqual([
            KR,
        ]);
        expect(parseTopicsInput({ kind: 'symbol', symbol: 'aapl' })).toEqual([
            { kind: 'symbol', symbol: 'AAPL' },
        ]);
        expect(parseTopicsInput({ kind: 'fear_greed', market: 'jp' })).toEqual(
            []
        );
        expect(parseTopicsInput({})).toEqual([]);
    });

    it('공포 탐욕은 markets 배열이나 쉼표 문자열로 여러 시장을 순서대로 읽는다', () => {
        expect(
            parseTopicsInput({ kind: 'fear_greed', markets: ['us', 'kr'] })
        ).toEqual([US, KR]);
        expect(
            parseTopicsInput({ kind: 'fear_greed', markets: 'kr,us' })
        ).toEqual([KR, US]);
        const form = new FormData();
        form.set('kind', 'fear_greed');
        form.set('markets', 'us,kr');
        expect(parseTopicsInput(form)).toEqual([US, KR]);
    });

    it('시장 하나짜리 markets도 항목 하나다', () => {
        expect(
            parseTopicsInput({ kind: 'fear_greed', markets: ['kr'] })
        ).toEqual([KR]);
    });

    it('모르는 시장, 중복, 빈 목록, 허용 개수 초과, 문자열이 아닌 값은 통째로 거절한다', () => {
        const invalid = [
            ['us', 'jp'],
            ['us', 'us'],
            [],
            ['us', 'kr', 'crypto', 'us'],
            [1, 'us'],
            '',
            'us,',
        ];
        invalid.forEach(markets =>
            expect(parseTopicsInput({ kind: 'fear_greed', markets })).toEqual(
                []
            )
        );
    });

    it('시장 셋까지는 받는다(허용 목록 전부)', () => {
        expect(
            parseTopicsInput({
                kind: 'fear_greed',
                markets: ['us', 'kr', 'crypto'],
            })
        ).toHaveLength(3);
    });

    it('markets는 공포 탐욕 항목에서만 읽는다(다른 종류는 market·symbol 필드를 쓴다)', () => {
        expect(
            parseTopicsInput({
                kind: 'market_wrap',
                market: 'us',
                markets: 'us,kr',
            })
        ).toEqual([{ kind: 'market_wrap', market: 'us' }]);
        expect(parseTopicsInput({ kind: 'signal', markets: 'us,kr' })).toEqual(
            []
        );
    });

    it('markets가 있으면 market 필드는 무시한다', () => {
        expect(
            parseTopicsInput({
                kind: 'fear_greed',
                market: 'crypto',
                markets: ['us', 'kr'],
            })
        ).toEqual([US, KR]);
    });
});

describe('suppressionKey', () => {
    const signal: MailAlertItem = {
        kind: 'signal',
        section: 'mine',
        market: 'us',
        symbol: 'NVDA',
        name: null,
        signalType: 'golden_cross',
        sessionDate: '2026-11-24',
        changePercent: 1.2,
    };

    it('신호 키는 시장·종목·유형이고 날짜와 섹션은 넣지 않는다', () => {
        expect(suppressionKey(signal)).toBe('s:us:NVDA:golden_cross');
        expect(
            suppressionKey({
                ...signal,
                section: 'hub',
                sessionDate: '2026-11-26',
            })
        ).toBe('s:us:NVDA:golden_cross');
    });

    it('아침 시장 요약 키는 시장과 세션 날짜다(다른 항목과 달리 날짜를 넣는다)', () => {
        const wrap: MailAlertItem = {
            kind: 'market_wrap',
            market: 'us',
            sessionDate: '2026-12-09',
            title: '12월 9일 미국 증시 마감',
            summary: null,
            rows: [],
            nextSession: [],
            expectation: null,
            issues: [],
            earnings: [],
            remarks: [],
            url: '/market/daily/us/2026-12-09',
        };

        expect(suppressionKey(wrap)).toBe('market_wrap:us:2026-12-09');
        expect(suppressionKey({ ...wrap, sessionDate: '2026-12-10' })).toBe(
            'market_wrap:us:2026-12-10'
        );
        expect(
            suppressionKey({ ...wrap, title: '다른 제목', summary: 'x' })
        ).toBe('market_wrap:us:2026-12-09');
    });

    it('공포·탐욕 키는 시장과 구간이고 날짜와 점수는 넣지 않는다', () => {
        expect(
            suppressionKey({
                kind: 'fear_greed',
                market: 'kr',
                zone: 'EXTREME_FEAR',
                date: '2026-11-24',
                score: 12,
            })
        ).toBe('f:kr:EXTREME_FEAR');
    });

    it('종목 공포·탐욕 키는 종목과 구간이고 시장·날짜·점수는 넣지 않는다', () => {
        expect(
            suppressionKey({
                kind: 'symbol_fear_greed',
                market: 'us',
                symbol: 'NVDA',
                zone: 'EXTREME_GREED',
                date: '2026-11-24',
                score: 88,
            })
        ).toBe('sf:NVDA:EXTREME_GREED');
    });

    describe('달라진 점 키', () => {
        const base = {
            kind: 'change' as const,
            section: 'mine' as const,
            market: 'us' as const,
            symbol: 'NVDA',
            name: null,
            sessionDate: '2026-11-24',
        };
        const analyzedAt = '2026-11-20T01:00:00.000Z';

        it('추세 키는 시장과 종목뿐이다(바뀐 방향과 날짜는 넣지 않는다)', () => {
            const up = suppressionKey({
                ...base,
                change: { kind: 'trend', from: 'neutral', to: 'bullish' },
            });
            const down = suppressionKey({
                ...base,
                sessionDate: '2026-11-26',
                change: { kind: 'trend', from: 'bullish', to: 'bearish' },
            });

            expect(up).toBe('t:us:NVDA');
            expect(down).toBe(up);
        });

        it('지지·저항선 키는 분석 시각, 선의 종류, 가격이다(종가와 방향은 넣지 않는다)', () => {
            const key = suppressionKey({
                ...base,
                change: {
                    kind: 'level',
                    side: 'support',
                    direction: 'down',
                    price: 180.5,
                    close: 178,
                    analyzedAt,
                },
            });

            expect(key).toBe(`l:us:NVDA:${analyzedAt}:support:180.5`);
        });

        it('진입 구간과 무효화 기준 키는 분석 시각과 위치다', () => {
            expect(
                suppressionKey({
                    ...base,
                    change: {
                        kind: 'plan_zone',
                        position: 'above_zone',
                        low: 1,
                        high: 2,
                        close: 3,
                        analyzedAt,
                    },
                })
            ).toBe(`pp:us:NVDA:${analyzedAt}:above_zone`);
            expect(
                suppressionKey({
                    ...base,
                    change: {
                        kind: 'plan_stopped',
                        stop: 1,
                        close: 0.5,
                        analyzedAt,
                    },
                })
            ).toBe(`pp:us:NVDA:${analyzedAt}:stopped`);
        });

        it('종류마다 키 접두사가 달라 서로 겹치지 않는다', () => {
            const keys = [
                suppressionKey({
                    ...base,
                    change: { kind: 'trend', from: 'neutral', to: 'bullish' },
                }),
                suppressionKey({
                    ...base,
                    change: {
                        kind: 'level',
                        side: 'resistance',
                        direction: 'up',
                        price: 1,
                        close: 2,
                        analyzedAt,
                    },
                }),
                suppressionKey({
                    ...base,
                    change: {
                        kind: 'plan_stopped',
                        stop: 1,
                        close: 0.5,
                        analyzedAt,
                    },
                }),
                'f:us:EXTREME_FEAR',
                's:us:NVDA:golden_cross',
                suppressionKey({
                    kind: 'symbol_fear_greed',
                    market: 'us',
                    symbol: 'NVDA',
                    zone: 'EXTREME_FEAR',
                    date: '2026-11-24',
                    score: 10,
                }),
            ];

            expect(new Set(keys.map(key => key.split(':')[0])).size).toBe(
                keys.length
            );
        });
    });
});

describe('rowToTopic의 세부 선택', () => {
    it('저장된 범주와 구간을 항목에 싣는다', () => {
        expect(
            rowToTopic({
                kind: 'symbol',
                key: 'AAPL',
                options: { categories: ['bearish', 'trend'] },
            })
        ).toEqual({
            kind: 'symbol',
            symbol: 'AAPL',
            categories: ['trend', 'bearish'],
        });
        expect(
            rowToTopic({
                kind: 'symbol_fear_greed',
                key: 'NVDA',
                options: { zones: ['GREED'] },
            })
        ).toEqual({
            kind: 'symbol_fear_greed',
            symbol: 'NVDA',
            zones: ['GREED'],
        });
    });

    it('시장 공포 탐욕 항목도 고른 구간을 읽고, 선택이 없으면 기존 모양 그대로다', () => {
        expect(
            rowToTopic({
                kind: 'fear_greed',
                key: 'kr',
                options: { zones: ['NEUTRAL', 'FEAR', 'UNKNOWN'] },
            })
        ).toEqual({
            kind: 'fear_greed',
            market: 'kr',
            zones: ['FEAR', 'NEUTRAL'],
        });
        expect(
            rowToTopic({ kind: 'fear_greed', key: 'us', options: null })
        ).toStrictEqual({ kind: 'fear_greed', market: 'us' });
    });

    it('선택이 없으면 필드가 없는 기존 모양 그대로다', () => {
        expect(
            rowToTopic({ kind: 'symbol', key: 'AAPL', options: null })
        ).toStrictEqual({ kind: 'symbol', symbol: 'AAPL' });
        expect(
            rowToTopic({ kind: 'symbol_fear_greed', key: 'NVDA' })
        ).toStrictEqual({ kind: 'symbol_fear_greed', symbol: 'NVDA' });
    });

    it('다른 종류의 행은 선택을 무시한다', () => {
        expect(
            rowToTopic({
                kind: 'signal',
                key: 'golden_cross',
                options: { categories: ['trend'] },
            })
        ).toStrictEqual({ kind: 'signal', signalType: 'golden_cross' });
    });
});
