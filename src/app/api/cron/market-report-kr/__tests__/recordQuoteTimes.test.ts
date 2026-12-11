import type { MarketDataProvider, MarketQuote } from '@y0ngha/siglens-core';
import { recordQuoteTimes } from '../recordQuoteTimes';

function quote(symbol: string, timestamp?: number): MarketQuote {
    return {
        symbol,
        price: 100,
        changesPercentage: 1,
        name: symbol,
        ...(timestamp === undefined ? {} : { timestamp }),
    };
}

/** 내부 상태(`calls`)를 가진 공급자 — 감싼 뒤에도 `this`가 원본이어야 읽힌다. */
class StatefulProvider {
    calls = 0;
    private readonly quotes = new Map<string, MarketQuote | null>();

    set(symbol: string, value: MarketQuote | null): void {
        this.quotes.set(symbol, value);
    }

    getQuote(symbol: string): Promise<MarketQuote | null> {
        this.calls += 1;
        return Promise.resolve(this.quotes.get(symbol) ?? null);
    }

    describe(): string {
        return `calls=${this.calls}`;
    }
}

function asPort(provider: StatefulProvider): MarketDataProvider {
    // 이 테스트가 쓰는 메서드만 가진 가짜다. 포트의 나머지 메서드는 호출하지 않는다.
    return provider as unknown as MarketDataProvider;
}

describe('recordQuoteTimes', () => {
    it('getQuote가 돌려준 시세 시각을 시세의 심볼로 모은다', async () => {
        const base = new StatefulProvider();
        base.set('^KS11', quote('^KS11', 1_765_433_400));
        const { provider, quotedAtBySymbol } = recordQuoteTimes(asPort(base));

        const result = await provider.getQuote('^KS11');

        expect(result?.symbol).toBe('^KS11');
        expect(quotedAtBySymbol.get('^KS11')).toBe(1_765_433_400);
    });

    it('시각이 없는 시세와 시세 없음(null)은 기록하지 않는다', async () => {
        const base = new StatefulProvider();
        base.set('A', quote('A'));
        const { provider, quotedAtBySymbol } = recordQuoteTimes(asPort(base));

        await provider.getQuote('A');
        await provider.getQuote('MISSING');

        expect([...quotedAtBySymbol.keys()]).toEqual([]);
    });

    it('시세를 그대로 돌려주고 원본을 호출한다', async () => {
        const base = new StatefulProvider();
        const original = quote('X', 5);
        base.set('X', original);
        const { provider } = recordQuoteTimes(asPort(base));

        expect(await provider.getQuote('X')).toBe(original);
        expect(base.calls).toBe(1);
    });

    it('다른 메서드는 원본에 묶어 위임한다(내부 상태가 읽힌다)', async () => {
        const base = new StatefulProvider();
        const { provider } = recordQuoteTimes(asPort(base));

        await provider.getQuote('anything');

        expect(base.describe()).toBe('calls=1');
        expect((provider as unknown as StatefulProvider).describe()).toBe(
            'calls=1'
        );
    });

    it('떼어 낸 메서드도 원본에 묶여 있어 내부 상태를 읽는다', async () => {
        const base = new StatefulProvider();
        const { provider } = recordQuoteTimes(asPort(base));
        await provider.getQuote('anything');

        // Proxy가 감싼 포트 타입에는 테스트 공급자의 메서드가 없어 실제 모양으로 다시 본다.
        const { describe: detached } = provider as unknown as StatefulProvider;

        expect(detached()).toBe('calls=1');
    });

    it('함수가 아닌 속성은 값 그대로 읽는다', async () => {
        const base = new StatefulProvider();
        const { provider } = recordQuoteTimes(asPort(base));
        await provider.getQuote('anything');

        // 포트 타입에는 `calls`가 없어 테스트 공급자의 실제 모양으로 다시 본다.
        expect((provider as unknown as StatefulProvider).calls).toBe(1);
    });
});
