import { isVisualBlock } from '@/entities/chat-conversation/lib/chartBlock';
import type {
    ChatChartBlock,
    ChatDrawableBlock,
} from '@/entities/chat-conversation/types';
import { formatSymbolLabel } from '@/entities/ticker/lib/ticker';
import { displayTicker } from '@/shared/lib/displayTicker';

/**
 * 답변 블록 한 장의 차트 제목. 캔들 차트만 제목을 갖고, 시각화 블록(비교·실적 등)은 자기 제목이 있어 `undefined`다.
 */
export function drawableBlockCaption(
    block: ChatDrawableBlock,
    captionOf: (block: ChatChartBlock) => string
): string | undefined {
    return isVisualBlock(block) ? undefined : captionOf(block);
}

/** "분석해 줘" 칩의 상한 — 후속 질문 줄이 칩으로 길어지지 않게 한다. */
export const CHART_ANALYSIS_CHIPS_MAX = 2;

/**
 * 차트 캡션·칩의 종목 표기 — 메일·가격대 카드와 같은 규칙(`formatSymbolLabel`)이다. `labels`는 원문 심볼(`005930.KS`)을
 * 키로 한 표시 이름이고, 코드는 거래소 접미사를 뗀 단축 코드(`005930`)다. 이름을 모르면 코드만 나온다.
 */
export function chartSymbolLabel(
    symbol: string,
    labels: Readonly<Record<string, string>>
): string {
    return formatSymbolLabel(displayTicker(symbol), labels[symbol], symbol);
}

/** 봉만 있고 분석 작도가 없는 캔들 차트인가 — 시각화 블록과 분석 차트는 아니다. */
function isBarsOnlyChart(block: ChatDrawableBlock): block is ChatChartBlock {
    return !isVisualBlock(block) && block.analyzedAt === null;
}

interface ChartAnalysisFollowUpsInput {
    /** 답변에 그려지는 차트(`messageCharts`의 결과). */
    readonly charts: readonly { readonly block: ChatDrawableBlock }[];
    /** 차트 한 장의 캡션("애플 (AAPL) 일봉"). */
    readonly captionOf: (block: ChatChartBlock) => string;
    /** 캡션을 칩 문장으로("… 분석해 줘"). */
    readonly chipText: (caption: string) => string;
    /** 모델이 준 후속 질문. */
    readonly modelItems: readonly string[];
}

/**
 * 후속 질문 칩 목록: 봉만 있는 차트마다 "분석해 줘" 칩을 앞에 두고, 모델의 후속 질문이 뒤따른다. 같은 종목·주기는
 * 한 칩이고 최대 {@link CHART_ANALYSIS_CHIPS_MAX}개다. 모델이 같은 문장을 이미 줬으면 그쪽을 빼 한 번만 보인다.
 */
export function chartAnalysisFollowUps({
    charts,
    captionOf,
    chipText,
    modelItems,
}: ChartAnalysisFollowUpsInput): string[] {
    const seen = new Set<string>();
    const chips = charts
        .map(c => c.block)
        .filter(isBarsOnlyChart)
        .filter(block => {
            const key = `${block.symbol}|${block.timeframe}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        })
        .slice(0, CHART_ANALYSIS_CHIPS_MAX)
        .map(block => chipText(captionOf(block)));
    const chipSet = new Set(chips.map(chip => chip.trim()));
    return [...chips, ...modelItems.filter(item => !chipSet.has(item.trim()))];
}
