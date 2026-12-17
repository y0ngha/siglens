import { loadKrTreasury, toSnapshotKrTreasury } from '../krTreasury';

const ITEMS = { year3: '010200000', year10: '010210000' } as const;

const obs = (date: string, value: number) => ({ date, value });

describe('toSnapshotKrTreasury', () => {
    it('세션 날짜 이하 최신 관측일을 기준일로, 그 앞 관측을 이전 값으로 둔다', () => {
        expect(
            toSnapshotKrTreasury(
                [obs('2026-12-09', 2.95), obs('2026-12-10', 2.91)],
                [obs('2026-12-09', 3.12), obs('2026-12-10', 3.1)],
                '2026-12-11'
            )
        ).toEqual({
            asOf: '2026-12-10',
            year3: 2.91,
            year10: 3.1,
            prevYear3: 2.95,
            prevYear10: 3.12,
        });
    });

    it('세션 날짜 뒤 관측은 쓰지 않는다', () => {
        expect(
            toSnapshotKrTreasury(
                [obs('2026-12-10', 2.91), obs('2026-12-12', 2.8)],
                [],
                '2026-12-11'
            )
        ).toEqual({
            asOf: '2026-12-10',
            year3: 2.91,
            year10: null,
            prevYear3: null,
            prevYear10: null,
        });
    });

    it('쓸 관측이 없으면 null이다', () => {
        expect(toSnapshotKrTreasury([], [], '2026-12-11')).toBeNull();
    });
});

describe('loadKrTreasury', () => {
    it('두 만기를 세션 날짜 14일 앞부터 읽는다', async () => {
        const fetchRate = vi.fn(async (item: string) => ({
            ok: true as const,
            data: [obs('2026-12-10', item === ITEMS.year3 ? 2.91 : 3.1)],
        }));

        const snapshot = await loadKrTreasury('2026-12-11', fetchRate, ITEMS);

        expect({
            snapshot,
            calls: fetchRate.mock.calls,
        }).toEqual({
            snapshot: {
                asOf: '2026-12-10',
                year3: 2.91,
                year10: 3.1,
                prevYear3: null,
                prevYear10: null,
            },
            calls: [
                [ITEMS.year3, '2026-11-27', '2026-12-11'],
                [ITEMS.year10, '2026-11-27', '2026-12-11'],
            ],
        });
    });

    it('한 만기만 실패하면 남은 만기로 만든다', async () => {
        const fetchRate = vi.fn(async (item: string) =>
            item === ITEMS.year3
                ? { ok: false as const, reason: 'http' as const }
                : { ok: true as const, data: [obs('2026-12-10', 3.1)] }
        );

        await expect(
            loadKrTreasury('2026-12-11', fetchRate, ITEMS)
        ).resolves.toMatchObject({ year3: null, year10: 3.1 });
    });

    it('둘 다 실패하면 이유를 담아 던진다', async () => {
        const fetchRate = vi.fn(async () => ({
            ok: false as const,
            reason: 'http' as const,
        }));

        await expect(
            loadKrTreasury('2026-12-11', fetchRate, ITEMS)
        ).rejects.toThrow('korean treasury unavailable (http/http)');
    });
});
