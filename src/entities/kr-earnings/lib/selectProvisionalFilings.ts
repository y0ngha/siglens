/**
 * DART 공시검색(`list.json`, 공정공시 `I002`) 행에서 한국 시황 글에 실을 잠정 실적 공시를 고른다. 순수 함수다.
 *
 * - 보고서명이 `…영업(잠정)실적(공정공시)`인 것만 고른다(`[기재정정]` 같은 머리말은 허용). 자회사 실적을 모회사가 내는
 *   `(자회사의 주요경영사항)`은 뺀다.
 * - 코스피 200·코스닥 150(`universe`)에 든 종목만 남긴다. 작은 종목까지 실으면 글이 나열이 된다.
 * - 한 종목이 여러 건이면 연결 기준을 별도 기준보다 앞세우고, 같은 기준이면 접수번호가 큰(나중) 것을 고른다(정정 공시).
 * - `excludeRceptNos`(앞 글에 이미 실은 공시)는 뺀다.
 * - 순서는 유니버스 순서(코스피 200 먼저)다. 실적 크기 순 정렬은 원문을 읽은 뒤 호출부가 한다.
 */

export interface ProvisionalFilingCandidate {
    symbol: string;
    nameKo: string;
    rceptNo: string;
    /** KST `YYYY-MM-DD`. */
    rceptDate: string;
    basis: 'consolidated' | 'separate';
}

export interface KrUniverseMember {
    symbol: string;
    koreanName: string;
}

const PROVISIONAL_REPORT = /영업\(잠정\)실적\(공정공시\)/;
const SUBSIDIARY_REPORT = /자회사/;
const RCEPT_NO = /^\d{14}$/;
const RCEPT_DATE = /^(\d{4})(\d{2})(\d{2})$/;

const text = (value: unknown): string =>
    typeof value === 'string' ? value.trim() : '';

/** 지수 유니버스 → 6자리 종목코드 색인. 순서(코스피 200 다음 코스닥 150)를 함께 담는다. */
export function universeByStockCode(
    members: readonly KrUniverseMember[]
): ReadonlyMap<string, KrUniverseMember & { rank: number }> {
    // `new Map(entries)`는 같은 키의 마지막 값이 남으므로 뒤집어 넣어 앞 순위(첫 값)가 남게 한다.
    return new Map(
        members
            .map(
                (member, rank) =>
                    [member.symbol.split('.')[0], { ...member, rank }] as const
            )
            .toReversed()
    );
}

function toCandidate(
    row: Readonly<Record<string, unknown>>,
    universe: ReadonlyMap<string, KrUniverseMember & { rank: number }>
): (ProvisionalFilingCandidate & { rank: number }) | null {
    const reportName = text(row.report_nm);
    if (!PROVISIONAL_REPORT.test(reportName)) return null;
    if (SUBSIDIARY_REPORT.test(reportName)) return null;
    const member = universe.get(text(row.stock_code));
    if (member === undefined) return null;
    const rceptNo = text(row.rcept_no);
    const date = RCEPT_DATE.exec(text(row.rcept_dt));
    if (!RCEPT_NO.test(rceptNo) || date === null) return null;
    return {
        symbol: member.symbol,
        nameKo: member.koreanName || text(row.corp_name),
        rceptNo,
        rceptDate: `${date[1]}-${date[2]}-${date[3]}`,
        basis: reportName.includes('연결') ? 'consolidated' : 'separate',
        rank: member.rank,
    };
}

const BASIS_ORDER = { consolidated: 0, separate: 1 } as const;

/** 같은 종목의 공시 중 실을 것이 앞에 오는 순서: 연결 우선, 그다음 나중 접수. */
function byPreference(
    a: ProvisionalFilingCandidate,
    b: ProvisionalFilingCandidate
): number {
    if (a.basis !== b.basis) return BASIS_ORDER[a.basis] - BASIS_ORDER[b.basis];
    return b.rceptNo.localeCompare(a.rceptNo);
}

export function selectProvisionalFilings(
    rows: readonly Readonly<Record<string, unknown>>[],
    universe: readonly KrUniverseMember[],
    excludeRceptNos: ReadonlySet<string> = new Set()
): ProvisionalFilingCandidate[] {
    const index = universeByStockCode(universe);
    const candidates = rows
        .flatMap(row => {
            const candidate = toCandidate(row, index);
            return candidate === null || excludeRceptNos.has(candidate.rceptNo)
                ? []
                : [candidate];
        })
        .toSorted(byPreference);
    // 종목마다 가장 앞선 공시 하나. `new Map(entries)`는 마지막 값이 남으므로 뒤집어 넣는다.
    const bySymbol = new Map(
        candidates
            .map(candidate => [candidate.symbol, candidate] as const)
            .toReversed()
    );
    return [...bySymbol.values()]
        .toSorted((a, b) => a.rank - b.rank)
        .map(candidate => ({
            symbol: candidate.symbol,
            nameKo: candidate.nameKo,
            rceptNo: candidate.rceptNo,
            rceptDate: candidate.rceptDate,
            basis: candidate.basis,
        }));
}
