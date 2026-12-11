// @vitest-environment node
import { OG_IMAGE_CACHE_CONTROL } from '@/shared/lib/og';
import { buildMarketOgImage } from '../buildMarketOgImage';

const { mockImageResponse, mockLoadOgFont } = vi.hoisted(() => ({
    mockImageResponse: vi.fn(),
    mockLoadOgFont: vi.fn(),
}));

vi.mock('next/og', () => ({
    ImageResponse: vi.fn().mockImplementation(function (
        jsx: unknown,
        opts: unknown
    ) {
        mockImageResponse(jsx, opts);
        return { jsx, opts } as unknown;
    }),
}));
vi.mock('../loadOgFont', () => ({
    loadOgFont: vi.fn((locale: string) => mockLoadOgFont(locale)),
}));

const MOVES = [
    { label: 'S&P 500', value: '+0.30%', direction: 'up' },
    { label: '나스닥', value: '-0.45%', direction: 'down' },
    { label: '다우', value: '0.00%', direction: 'flat' },
] as const;

function render(
    overrides: Partial<Parameters<typeof buildMarketOgImage>[0]> = {}
) {
    return buildMarketOgImage({
        dateLabel: '2026년 12월 9일',
        title: '12월 9일 미국 증시 마감: S&P 500 보합',
        moves: MOVES,
        ...overrides,
    });
}

function lastCall() {
    const [jsx, opts] = mockImageResponse.mock.lastCall as [
        unknown,
        {
            width: number;
            height: number;
            fonts?: unknown[];
            headers: Record<string, string>;
        },
    ];
    return { rendered: JSON.stringify(jsx), opts };
}

describe('buildMarketOgImage', () => {
    beforeEach(() => {
        mockImageResponse.mockClear();
        mockLoadOgFont.mockReset();
        mockLoadOgFont.mockResolvedValue(null);
    });

    it('날짜, 제목, 핵심 움직임의 이름과 값을 그린다', async () => {
        await render();

        const { rendered } = lastCall();
        for (const text of [
            '2026년 12월 9일',
            '12월 9일 미국 증시 마감: S&P 500 보합',
            'S&P 500',
            '+0.30%',
            '나스닥',
            '-0.45%',
            '0.00%',
        ]) {
            expect(rendered).toContain(text);
        }
    });

    it('방향마다 색이 다르다: 상승 teal, 하락 red, 보합 muted', async () => {
        await render();

        const { rendered } = lastCall();
        expect(rendered).toContain('#26a69a');
        expect(rendered).toContain('#ef5350');
        expect(rendered).toContain('#a0a1ac');
    });

    it('한국어 폰트를 받아 싣고 1200x630이며 CDN 장기 캐시 헤더다', async () => {
        const font = {
            name: 'Noto Sans KR',
            data: new ArrayBuffer(8),
            style: 'normal',
            weight: 700,
        };
        mockLoadOgFont.mockResolvedValue(font);

        await render();

        const { opts } = lastCall();
        expect(mockLoadOgFont).toHaveBeenCalledWith('ko');
        expect(opts.fonts).toEqual([font]);
        expect([opts.width, opts.height]).toEqual([1200, 630]);
        expect(opts.headers['cache-control']).toBe(OG_IMAGE_CACHE_CONTROL);
    });

    it('핵심 움직임이 없어도 날짜와 제목은 그린다', async () => {
        await render({ moves: [] });

        const { rendered } = lastCall();
        expect(rendered).toContain('2026년 12월 9일');
        expect(rendered).not.toContain('2px solid');
    });

    it('긴 제목은 글자를 한 단계 줄여 그린다', async () => {
        await render({ title: '가'.repeat(41) });
        const long = lastCall().rendered;
        await render({ title: '가'.repeat(40) });
        const short = lastCall().rendered;

        expect(long).toContain('"fontSize":50');
        expect(short).toContain('"fontSize":60');
        expect(long).not.toContain('"fontSize":60');
    });
});
