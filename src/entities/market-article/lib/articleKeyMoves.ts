import { articleIndexLabel } from '@/shared/config/marketArticle';
import type {
    KrCloseSnapshotV1,
    KrPreopenSnapshotV1,
    QuoteRow,
    UsCloseSnapshotV1,
    UsPreopenSnapshotV1,
} from '../model';
import { FLAT_CHANGE_THRESHOLD_PCT } from './buildArticleTitle';

/**
 * 공유 카드에 올리는 핵심 움직임 한 줄: 이름과 부호가 붙은 등락률. 지수는 카드 제목과 같은 이름(`articleIndexLabel`)이고,
 * 나머지는 스냅샷의 `nameKo`다.
 */
export interface ArticleKeyMove {
    readonly label: string;
    /** `+0.30%`, `-1.20%`, `0.00%`. 보합 범위는 부호가 없다(`describeChange`와 같은 문턱). */
    readonly value: string;
    readonly direction: 'up' | 'down' | 'flat';
}

/** 공유 카드에 싣는 최대 줄 수. 더 싣으면 작은 글자가 카드 미리보기에서 읽히지 않는다. */
export const ARTICLE_KEY_MOVES_LIMIT = 3;

export type KeyMoveSnapshot =
    | Pick<UsCloseSnapshotV1, 'market' | 'kind' | 'indices'>
    | Pick<UsPreopenSnapshotV1, 'market' | 'kind' | 'futures'>
    | Pick<KrCloseSnapshotV1, 'market' | 'kind' | 'indices' | 'fx'>
    | Pick<
          KrPreopenSnapshotV1,
          'market' | 'kind' | 'futures' | 'fx' | 'usOvernight'
      >;

const KR_KOSPI200_FUTURES_SYMBOL = 'KS200FUT';
const KR_USDKRW_SYMBOL = 'USDKRW';

/** `^GSPC`와 `GSPC`를 같은 지수로 본다. */
const bare = (symbol: string): string => symbol.replace(/^\^/, '');

function pick(
    rows: readonly QuoteRow[] | undefined,
    symbols: readonly string[]
): QuoteRow[] {
    return symbols.flatMap(symbol => {
        const row = rows?.find(candidate => bare(candidate.symbol) === symbol);
        return row === undefined ? [] : [row];
    });
}

function directionOf(changePct: number): ArticleKeyMove['direction'] {
    if (Math.abs(changePct) < FLAT_CHANGE_THRESHOLD_PCT) return 'flat';
    return changePct > 0 ? 'up' : 'down';
}

function toMove(row: QuoteRow): ArticleKeyMove {
    const direction = directionOf(row.changePct);
    const flat = direction === 'flat';
    const magnitude = Math.abs(row.changePct).toFixed(2);
    return {
        label: articleIndexLabel(bare(row.symbol), row.nameKo),
        value: flat
            ? `${magnitude}%`
            : `${direction === 'up' ? '+' : '-'}${magnitude}%`,
        direction,
    };
}

/**
 * 글 한 편의 공유 카드(OG 이미지)에 올릴 핵심 움직임 2~3개를 표 스냅샷에서 고른다. 숫자는 표의 값 그대로다(제목과 같은
 * 출처라 카드와 제목이 어긋날 수 없다).
 *
 * - 미국 마감: S&P 500, 나스닥, 다우. 미국 개장 전: S&P 500·나스닥 100·다우·러셀 선물(있는 것만).
 * - 한국 마감: 코스피, 코스닥, 원/달러. 한국 개장 전: **코스피 200 선물**(`KS200FUT`만, 다른 선물은 싣지 않는다), 원/달러, 간밤 S&P 500·나스닥 — 제목과 같은 순서로
 *   한국 지표를 앞세운다.
 *
 * 시세가 없는 항목은 건너뛰므로 3개보다 적을 수 있고 모두 없으면 빈 배열이다.
 */
export function articleKeyMoves(
    snapshot: KeyMoveSnapshot
): readonly ArticleKeyMove[] {
    const rows = ((): QuoteRow[] => {
        if (snapshot.market === 'us') {
            return 'indices' in snapshot
                ? pick(snapshot.indices, ['GSPC', 'IXIC', 'DJI'])
                : pick(snapshot.futures, ['ES=F', 'NQ=F', 'YM=F', 'RTY=F']);
        }
        if ('indices' in snapshot)
            return [
                ...pick(snapshot.indices, ['KS11', 'KQ11']),
                ...snapshot.fx,
            ];
        // 제목(`buildKrPreopenTitle`)과 같은 선택: 코스피 200 선물, 원/달러, 간밤 미국 지수. 선물 배열의 첫 줄이 아니라 심볼로 고른다.
        return [
            ...pick(snapshot.futures, [KR_KOSPI200_FUTURES_SYMBOL]),
            ...pick(snapshot.fx, [KR_USDKRW_SYMBOL]),
            ...pick(snapshot.usOvernight?.rows, ['GSPC', 'IXIC']),
        ];
    })();
    return rows.slice(0, ARTICLE_KEY_MOVES_LIMIT).map(toMove);
}
