import { fetchMarketWrapMailOpen } from '@/features/mail-alert/lib/fetchMarketWrapMailOpen';

const fetchMock = vi.hoisted(() => vi.fn());

beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

function respond(body: unknown, status = 200): void {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

describe('fetchMarketWrapMailOpen', () => {
    it('open이 true일 때만 열림이다', async () => {
        respond({ open: true });

        await expect(
            fetchMarketWrapMailOpen(new AbortController().signal)
        ).resolves.toBe(true);
    });

    it.each([
        ['false', { open: false }],
        ['문자열', { open: 'true' }],
        ['키 없음', {}],
        ['배열', [true]],
        ['null', null],
    ])('응답이 %s이면 닫힘이다', async (_label, body) => {
        respond(body);

        await expect(
            fetchMarketWrapMailOpen(new AbortController().signal)
        ).resolves.toBe(false);
    });

    it('2xx가 아니면 던진다', async () => {
        respond({ open: true }, 503);

        await expect(
            fetchMarketWrapMailOpen(new AbortController().signal)
        ).rejects.toThrow('503');
    });
});
