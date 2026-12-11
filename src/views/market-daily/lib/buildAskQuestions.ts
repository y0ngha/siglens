import type {
    SnapshotExpectations,
    UsCloseSnapshot,
    UsPreopenSnapshot,
} from '@/entities/market-article/model';

/**
 * 시장 글 아래 "시그렌즈 AI에게 물어보기" 질문의 종류. 문장은 카탈로그(`views.market-daily`)가 갖고 여기서는 화면의 데이터로
 * 어떤 질문을 몇 개 고를지만 정한다(문장으로 옮기는 `switch`는 각 페이지가 갖는다: 카탈로그 키를 문자열 리터럴로 부르는 곳이어야
 * `i18n:extract`가 키를 쓰는 것으로 센다). 한 화면의 질문은 많아야 `MAX_ASK_QUESTIONS`개다.
 */
export type CloseAskSpec =
    | { key: 'askQuestion'; date: string }
    | { key: 'askSectorUp' | 'askSectorDown'; date: string; sector: string }
    | { key: 'askFomc' }
    | { key: 'askEvent'; event: string };

export type PreopenAskSpec =
    | { key: 'preopenAskQuestion'; date: string }
    | { key: 'askPremarketMover'; name: string }
    | { key: 'askFomc' }
    | { key: 'askEvent'; event: string };

export const MAX_ASK_QUESTIONS = 3;

/** 섹터 등락이 이 크기(%) 미만이면 "왜 움직였나"를 물을 만한 일이 아니다. */
const SECTOR_MOVE_MIN_PCT = 0.5;

const hasFomcRow = (expectations: SnapshotExpectations | null): boolean =>
    expectations?.rows.some(row => row.meaning.kind === 'fomc') ?? false;

/**
 * 시장 기대에 FOMC 줄이 있으면 FOMC 확률 질문, 없으면 중요 지표 질문(High 먼저), 둘 다 없으면 질문을 더하지 않는다.
 * 질문에는 한국어 이름이 있는 지표만 쓴다: 이름이 비면(번역이 아직 없다) 영문 원문을 한국어 문장에 끼우지 않고 그 질문을 뺀다.
 */
function expectationOrEventQuestion(
    expectations: SnapshotExpectations | null,
    economic: readonly { event: string; nameKo: string; impact: string }[]
): ({ key: 'askFomc' } | { key: 'askEvent'; event: string })[] {
    if (hasFomcRow(expectations)) return [{ key: 'askFomc' }];
    const named = economic.filter(item => item.nameKo !== '');
    const row = named.find(item => item.impact === 'High') ?? named[0];
    return row === undefined ? [] : [{ key: 'askEvent', event: row.nameKo }];
}

/**
 * 장 마감 글의 질문: 그날 시장이 왜 그랬는지(늘), 가장 크게 움직인 섹터, 다음 FOMC 확률(시장 기대가 있을 때) 또는 다음
 * 거래일 중요 지표. 데이터가 없는 질문은 만들지 않는다.
 */
export function closeAskQuestions(
    snapshot: UsCloseSnapshot,
    sessionLabel: string
): CloseAskSpec[] {
    const mover = snapshot.sectors
        .filter(row => Math.abs(row.changePct) >= SECTOR_MOVE_MIN_PCT)
        .toSorted((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct))[0];
    const specs: CloseAskSpec[] = [
        { key: 'askQuestion', date: sessionLabel },
        ...(mover === undefined
            ? []
            : [
                  {
                      key:
                          mover.changePct < 0
                              ? ('askSectorDown' as const)
                              : ('askSectorUp' as const),
                      date: sessionLabel,
                      sector: mover.nameKo,
                  },
              ]),
        ...expectationOrEventQuestion(
            snapshot.schemaVersion === 3 ? snapshot.expectations : null,
            snapshot.nextSession.economic
        ),
    ];
    return specs.slice(0, MAX_ASK_QUESTIONS);
}

/**
 * 장 시작 전 글의 질문: 오늘 개장이 어떨지(늘), 프리마켓에서 가장 크게 움직인 종목, 다음 FOMC 확률 또는 오늘 중요 지표.
 */
export function preopenAskQuestions(
    snapshot: UsPreopenSnapshot,
    sessionLabel: string
): PreopenAskSpec[] {
    const mover = snapshot.premarketMovers?.[0];
    const specs: PreopenAskSpec[] = [
        { key: 'preopenAskQuestion', date: sessionLabel },
        ...(mover === undefined
            ? []
            : [{ key: 'askPremarketMover' as const, name: mover.nameKo }]),
        ...expectationOrEventQuestion(
            snapshot.expectations,
            snapshot.today.economic
        ),
    ];
    return specs.slice(0, MAX_ASK_QUESTIONS);
}
