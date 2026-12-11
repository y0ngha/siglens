import { US_EQUITY_SESSION } from '@y0ngha/siglens-core';
import { marketDailyArticlePath } from '@/entities/market-article/lib/articlePaths';
import type {
    MarketArticleRecord,
    QuoteRow,
    SnapshotUsOvernight,
} from '@/entities/market-article/model';
import { previousSessionDate } from '@/shared/lib/marketSessionDate';

/** 간밤 미국 장 맥락에 싣는 지수. 순서가 표 순서다. 심볼은 스냅샷의 캐럿 없는 표기다. */
const OVERNIGHT_INDEX_SYMBOLS = ['GSPC', 'IXIC', 'DJI'] as const;

/**
 * 한국 세션 날짜 `krSessionDate`(KST)의 "간밤" 미국 장 = 그 날짜 **이전의 가장 최근 미국 거래일**(ET). 주말과 미국 휴장일(추수감사절·
 * 성금요일 등)은 core의 NYSE 달력이 건너뛴다. 한국 세션 날짜가 월요일이면 지난 금요일이고, 미국이 하루 쉰 다음 날이면 그 전 거래일이다.
 */
export function expectedUsSessionDate(krSessionDate: string): string {
    return previousSessionDate(US_EQUITY_SESSION, krSessionDate);
}

function indexKey(symbol: string): string {
    return symbol.replace(/^\^/, '');
}

/**
 * 간밤 미국 장 맥락을 직전 미국 장 마감 글(`published`)에서 뽑는다. 숫자는 그 글의 표 스냅샷 값이라 미국 글과 어긋나지 않는다.
 * 글의 세션 날짜가 **기대하는 직전 미국 거래일**(`expectedUsSessionDate`)과 정확히 같을 때만 쓴다 — 그 거래일 글이 없어 더 오래된
 * 글이 걸려 오면 "간밤"이 아닌 며칠 전 장을 간밤이라 쓰게 되므로 `null`이다(호출부가 `missing`에 적고 입력에서 뺀다). 글이 없거나 지수
 * 행이 하나도 없어도 `null`이다. 순수 함수다.
 */
export function toSnapshotUsOvernight(
    article: MarketArticleRecord | null,
    krSessionDate: string
): SnapshotUsOvernight | null {
    if (article === null) return null;
    if (article.sessionDate !== expectedUsSessionDate(krSessionDate))
        return null;
    const rows: QuoteRow[] = OVERNIGHT_INDEX_SYMBOLS.flatMap(symbol => {
        const row = article.data.indices.find(
            index => indexKey(index.symbol) === symbol
        );
        // 전 거래일 같은 시각 대비(`vsPrevSameTimePct`)는 미국 글의 표 값이라 한국 글에는 싣지 않는다.
        return row === undefined
            ? []
            : [
                  {
                      symbol: row.symbol,
                      nameKo: row.nameKo,
                      price: row.price,
                      changePct: row.changePct,
                      asOf: row.asOf,
                  },
              ];
    });
    if (rows.length === 0) return null;
    return {
        sessionDate: article.sessionDate,
        title: article.title,
        path: marketDailyArticlePath(article.slug),
        rows,
    };
}
