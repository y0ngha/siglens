import { mapChunked } from '../mapChunked';

describe('mapChunked', () => {
    it('입력 순서대로 결과를 돌려준다', async () => {
        await expect(
            mapChunked([1, 2, 3, 4, 5], 2, async n => n * 10)
        ).resolves.toEqual([10, 20, 30, 40, 50]);
    });

    it('빈 입력은 작업 없이 빈 배열이다', async () => {
        const work = vi.fn();

        await expect(mapChunked([], 3, work)).resolves.toEqual([]);
        expect(work).not.toHaveBeenCalled();
    });

    it('동시에 떠 있는 작업이 청크 크기를 넘지 않는다', async () => {
        const state = { running: 0, peak: 0 };
        const gates: Array<() => void> = [];
        const work = async (n: number): Promise<number> => {
            state.running += 1;
            state.peak = Math.max(state.peak, state.running);
            await new Promise<void>(resolve => gates.push(resolve));
            state.running -= 1;
            return n;
        };

        const done = mapChunked([1, 2, 3, 4, 5, 6, 7], 3, work);
        // 청크(3, 3, 1)가 시작될 때마다 떠 있는 작업을 직접 끝낸다.
        for (const size of [3, 3, 1]) {
            await vi.waitFor(() => expect(gates).toHaveLength(size));
            gates.splice(0).forEach(open => open());
        }
        await done;

        expect(state.peak).toBe(3);
    });

    it('앞 청크가 끝나기 전에는 다음 청크를 시작하지 않는다', async () => {
        const started = new Set<number>();
        let open!: () => void;
        const release = new Promise<void>(resolve => {
            open = resolve;
        });
        const work = async (n: number): Promise<number> => {
            started.add(n);
            if (n === 1) await release;
            return n;
        };

        const done = mapChunked([1, 2, 3], 2, work);
        await Promise.resolve();

        expect(started.has(3)).toBe(false);
        open();
        await done;
        expect(started.has(3)).toBe(true);
    });
});
