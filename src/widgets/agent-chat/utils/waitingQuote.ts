import { isVisualBlock } from '@/entities/chat-conversation/lib/chartBlock';
import type {
    ChatChartBlock,
    ChatDrawableBlock,
} from '@/entities/chat-conversation/types';
import type { ToolActivityItem } from '@/features/agent-chat/model/types';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import { displayTicker } from '@/shared/lib/displayTicker';
import { formatPrice, formatSignedPercent } from '@/shared/lib/priceFormat';

/** 등락률 소수 자릿수. 종목 화면의 큰 시세와 같다. */
const CHANGE_DIGITS = 2;

/** 새 분석을 기다리는 동안 먼저 말할 시세. */
export interface WaitingQuote {
    readonly symbol: string;
    readonly price: string;
    /** 부호가 붙은 전일 대비 등락률. */
    readonly change: string;
}

/** 지금 만들고 있는 새 분석(`run_fresh_analysis`) 호출. 없으면 `undefined`. */
export function runningAnalysis(
    tools: readonly ToolActivityItem[]
): ToolActivityItem | undefined {
    return tools.find(
        tool => tool.name === 'run_fresh_analysis' && tool.status === 'running'
    );
}

/** 모델이 넘긴 심볼과 블록의 심볼은 대소문자와 거래소 접미사가 다를 수 있다. */
function isSameSymbol(a: string, b: string): boolean {
    const keyOf = (symbol: string) => displayTicker(symbol).toUpperCase();
    return keyOf(a) === keyOf(b);
}

/**
 * 분석 중인 종목의 시세를 이미 도착한 차트에서 읽는다. 모델이 쓴 숫자가 아니라 도구가 방금 읽은 봉이라 답을 기다리지 않고 보일 수
 * 있다. 등락률은 마지막 두 봉의 종가 차이라 일봉일 때만 "전일 대비"다. 그 종목의 일봉 차트가 없으면 `null`이다.
 */
export function waitingQuote(
    analysis: ToolActivityItem,
    charts: readonly { readonly block: ChatDrawableBlock }[]
): WaitingQuote | null {
    const { symbol } = analysis.args;
    if (typeof symbol !== 'string') return null;
    const block = charts
        .map(chart => chart.block)
        .find(
            (candidate): candidate is ChatChartBlock =>
                !isVisualBlock(candidate) &&
                candidate.timeframe === '1Day' &&
                isSameSymbol(candidate.symbol, symbol)
        );
    const last = block?.bars.at(-1);
    const previous = block?.bars.at(-2);
    if (block === undefined || last === undefined || previous === undefined) {
        return null;
    }
    if (!(previous.close > 0)) return null;
    return {
        symbol: block.symbol,
        price: formatPrice(
            last.close,
            getDescriptor(block.marketProfile).priceFormat
        ),
        change: formatSignedPercent(
            ((last.close - previous.close) / previous.close) * 100,
            CHANGE_DIGITS
        ),
    };
}
