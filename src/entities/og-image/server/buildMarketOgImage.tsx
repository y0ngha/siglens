import { ImageResponse } from 'next/og';
import { SITE_NAME } from '@/shared/config/brand';
import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locales';
import {
    OG_ACCENT,
    OG_BG,
    OG_FG,
    OG_IMAGE_CACHE_CONTROL,
    OG_IMAGE_HEIGHT,
    OG_IMAGE_WIDTH,
    OG_MUTED,
    OG_SITE_NAME_FONT_SIZE,
} from '@/shared/lib/og';
import { loadOgFont } from './loadOgFont';

/** 핵심 움직임 한 줄. `direction`이 값의 색을 정한다(상승 teal, 하락 red, 보합 muted). */
export interface MarketOgMove {
    readonly label: string;
    readonly value: string;
    readonly direction: 'up' | 'down' | 'flat';
}

export interface MarketOgImageOptions {
    /** 날짜 줄(`2026년 12월 9일`). 카드 맨 위에 보인다. 날짜가 없는 허브 카드는 빈 문자열이다. */
    readonly dateLabel: string;
    /** 글·이슈 제목. 길면 글자 크기를 줄인다. */
    readonly title: string;
    /** 핵심 움직임(최대 3개). 비어 있으면 줄 자체를 그리지 않는다. */
    readonly moves: readonly MarketOgMove[];
    /** 기본값은 CDN 장기 캐시다(`OG_IMAGE_CACHE_CONTROL`). */
    readonly cacheControl?: string;
    /**
     * 제목을 그릴 폰트의 로케일. 글·이슈는 본문이 한국어 전용이라 기본값(한국어)이고, 로케일별 제목을 가진 허브(`/market`)만 넘긴다.
     */
    readonly locale?: Locale;
}

/**
 * 상승·하락 색은 차트와 같은 값이다(`DESIGN.md#DS-2`: teal `#26a69a` / red `#ef5350`). 소셜 카드는 항상 다크 배경이라
 * 다크 테마 값(알파 없음)을 그대로 쓴다.
 */
const MOVE_COLOR = {
    up: '#26a69a',
    down: '#ef5350',
    flat: OG_MUTED,
} as const;

const PADDING_X = 72;
const PADDING_Y = 56;
/** 제목이 이 글자 수를 넘으면 한 단계 작은 글자로 그려 세 줄 안에 담는다. */
const LONG_TITLE_CHARS = 40;
const TITLE_FONT_SIZE = 60;
const LONG_TITLE_FONT_SIZE = 50;

/**
 * 시장 글·이슈의 공유 카드(1200×630): 날짜, 제목, 핵심 움직임 2~3개. 본문이 한국어 전용이라 폰트는 항상 기본 로케일(한국어)이고,
 * 한글 폰트를 받지 못하면 `loadOgFont`가 던져 깨진 이미지가 캐시에 굳지 않는다.
 */
export async function buildMarketOgImage({
    dateLabel,
    title,
    moves,
    cacheControl = OG_IMAGE_CACHE_CONTROL,
    locale = DEFAULT_LOCALE,
}: MarketOgImageOptions): Promise<ImageResponse> {
    const font = await loadOgFont(locale);
    const titleSize =
        [...title].length > LONG_TITLE_CHARS
            ? LONG_TITLE_FONT_SIZE
            : TITLE_FONT_SIZE;
    return new ImageResponse(
        <div
            style={{
                width: '100%',
                height: '100%',
                background: OG_BG,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: `${PADDING_Y}px ${PADDING_X}px`,
            }}
        >
            <div
                style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                }}
            >
                <div
                    style={{
                        display: 'flex',
                        fontSize: 36,
                        fontWeight: 700,
                        color: OG_ACCENT,
                    }}
                >
                    {dateLabel}
                </div>
                <div
                    style={{
                        display: 'flex',
                        fontSize: OG_SITE_NAME_FONT_SIZE,
                        color: OG_MUTED,
                        letterSpacing: '0.04em',
                    }}
                >
                    {SITE_NAME}
                </div>
            </div>
            <div
                style={{
                    display: 'flex',
                    fontSize: titleSize,
                    fontWeight: 700,
                    color: OG_FG,
                    lineHeight: 1.3,
                    letterSpacing: '-0.02em',
                    wordBreak: 'keep-all',
                }}
            >
                {title}
            </div>
            <div style={{ display: 'flex', gap: 24, minHeight: 96 }}>
                {moves.map(move => (
                    <div
                        key={move.label}
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                            padding: '14px 24px',
                            border: `2px solid ${OG_MUTED}`,
                            borderRadius: 16,
                        }}
                    >
                        <div
                            style={{
                                display: 'flex',
                                fontSize: 28,
                                color: OG_MUTED,
                            }}
                        >
                            {move.label}
                        </div>
                        <div
                            style={{
                                display: 'flex',
                                fontSize: 44,
                                fontWeight: 700,
                                color: MOVE_COLOR[move.direction],
                            }}
                        >
                            {move.value}
                        </div>
                    </div>
                ))}
            </div>
        </div>,
        {
            width: OG_IMAGE_WIDTH,
            height: OG_IMAGE_HEIGHT,
            headers: { 'cache-control': cacheControl },
            fonts: font ? [font] : undefined,
        }
    );
}
