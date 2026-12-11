import type {
    KrCloseSnapshot,
    KrPreopenSnapshot,
} from '@/entities/market-article/model';
import { MAX_ASK_QUESTIONS } from './buildAskQuestions';

/**
 * 한국 시장 글 아래 "시그렌즈 AI에게 물어보기" 질문의 종류. 문장은 카탈로그(`views.market-daily`)가 갖고 여기서는 화면의 데이터로
 * 어떤 질문을 몇 개 고를지만 정한다(문장으로 옮기는 `switch`는 각 페이지가 갖는다, `buildAskQuestions.ts`와 같은 이유). 한국 글에는
 * 시장 기대 줄이 없어 FOMC 확률 질문은 없다.
 */
export type KrCloseAskSpec =
    | { key: 'krAskQuestion'; date: string }
    | { key: 'askSectorUp' | 'askSectorDown'; date: string; sector: string }
    | { key: 'askEvent'; event: string };

export type KrPreopenAskSpec =
    | { key: 'krPreopenAskQuestion'; date: string }
    | { key: 'askEvent'; event: string };

/** 섹터 등락이 이 크기(%) 미만이면 "왜 움직였나"를 물을 만한 일이 아니다. */
const SECTOR_MOVE_MIN_PCT = 0.5;

/**
 * 질문에는 한국어 이름이 있는 지표만 쓴다(이름이 비면 영문 원문을 한국어 문장에 끼우지 않고 그 질문을 뺀다). 중요도 High를 먼저
 * 고른다.
 */
function eventQuestion(
    economic: readonly { nameKo: string; impact: string }[]
): { key: 'askEvent'; event: string }[] {
    const named = economic.filter(item => item.nameKo !== '');
    const row = named.find(item => item.impact === 'High') ?? named[0];
    return row === undefined ? [] : [{ key: 'askEvent', event: row.nameKo }];
}

/** 한국 장 마감 글의 질문: 그날 코스피가 왜 그랬는지(늘), 가장 크게 움직인 섹터, 다음 거래일 중요 지표. 데이터가 없는 질문은 만들지 않는다. */
export function krCloseAskQuestions(
    snapshot: KrCloseSnapshot,
    sessionLabel: string
): KrCloseAskSpec[] {
    const mover = snapshot.sectors
        .filter(row => Math.abs(row.changePct) >= SECTOR_MOVE_MIN_PCT)
        .toSorted((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct))[0];
    const specs: KrCloseAskSpec[] = [
        { key: 'krAskQuestion', date: sessionLabel },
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
        ...eventQuestion(snapshot.nextSession.economic),
    ];
    return specs.slice(0, MAX_ASK_QUESTIONS);
}

/** 한국 장 시작 전 글의 질문: 오늘 개장이 어떨지(늘), 오늘 중요 지표. */
export function krPreopenAskQuestions(
    snapshot: KrPreopenSnapshot,
    sessionLabel: string
): KrPreopenAskSpec[] {
    const specs: KrPreopenAskSpec[] = [
        { key: 'krPreopenAskQuestion', date: sessionLabel },
        ...eventQuestion(snapshot.today.economic),
    ];
    return specs.slice(0, MAX_ASK_QUESTIONS);
}
