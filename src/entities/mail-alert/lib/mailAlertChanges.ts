import {
    alertablePlanLevels,
    type ChangeReference,
    type TechnicalChange,
} from '@y0ngha/siglens-core';
import type { MailAlertChange } from '../model';

/**
 * 코어가 읽은 두 종가 사이의 변화(`technicalChangesBetween`)를 메일이 말하는 모양으로 옮긴다. 코어의 순서(가격 판정,
 * 가격대, 추세)를 그대로 지킨다.
 *
 * - 신호(`signal_started`)는 여기서 다루지 않는다: 신호 줄은 기존 `signal` 항목이고, 발송기가 같은 결과에서 따로
 *   꺼낸다(`collectAlertSources`의 일봉 판정).
 * - 진입 구간 안·위·아래와 무효화 기준 이하만 줄로 만든다. 계획이 "없어졌다"는 판정(`no_zone`, `no_stop`,
 *   `no_room_above`)은 가격으로 말할 수 있는 사실이 아니어서 뺀다.
 * - 줄이 말해야 하는 가격(구간 양끝, 무효화 기준)을 분석에서 읽지 못하면 그 줄은 뺀다 — 값을 지어내지 않는다.
 */
export function toMailAlertChanges(
    changes: readonly TechnicalChange[],
    reference: ChangeReference | null
): MailAlertChange[] {
    return mergeOverlappingChanges(mapChanges(changes, reference));
}

/**
 * 한 종목의 줄 중 같은 말을 되풀이하는 것을 합친다(진입 구간 아래 마감, 지지선 이하 마감, 저항선 아래 마감이 한 종목에
 * 세 줄로 나가던 문제, 2026-12 QA).
 *
 * - 지지선 이하 줄은 진입 구간 아래 줄의 아래 경계와 같은 가격이면 뺀다. 같은 사실이다.
 * - 같은 변(지지선·저항선)을 같은 방향으로 넘은 줄이 둘 이상이면 한 줄로 합친다. 가격만 이어 말한다(저항선 $345.34, $346.78 아래로
 *   내려와 마감했어요). 먼저 나온 줄 자리에 남고 나머지는 뺀다.
 * - 저항선 아래로 내려온 줄은 진입 구간 아래 줄이나 지지선 이하 줄이 남아 있을 때만 뺀다. 가격이 내려왔다는 것은 그 줄이
 *   이미 말한다. 추세 변화 같은 다른 줄만 있으면 남긴다.
 */
export function mergeOverlappingChanges(
    changes: readonly MailAlertChange[]
): MailAlertChange[] {
    const belowZoneLows = new Set(
        changes.flatMap(change => (isBelowZone(change) ? [change.low] : []))
    );
    // 가격이 내려왔다는 말은 진입 구간 아래 줄이나 지지선 이하 줄이 이미 한다. 추세만 바뀐 날에는 저항선 줄을 남긴다.
    const priceFellIsSaid = changes.some(
        change => isBelowZone(change) || isSupportDown(change)
    );
    const kept = changes.filter(
        change =>
            !(isSupportDown(change) && belowZoneLows.has(change.price)) &&
            !(isResistanceDown(change) && priceFellIsSaid)
    );
    return mergeSameDirectionLevels(kept);
}

/** 같은 변·같은 방향의 선 줄을 첫 줄에 모은다. 같은 가격이 둘이면 한 번만 말한다. */
function mergeSameDirectionLevels(
    changes: readonly MailAlertChange[]
): MailAlertChange[] {
    const groups = changes.reduce((acc, change, index) => {
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — 다른 종류의 줄은 `side`·`direction`이 없어 `undefined:undefined` 모둠이 되고, 선 줄의 모둠 키와 겹치지 않아 아래 합치기에서 쓰이지 않는다. 이 검사는 타입을 좁히려는 것이다
        if (change.kind !== 'level') return acc;
        const key = levelGroupKey(change);
        const group = acc.get(key);
        acc.set(key, {
            first: group?.first ?? index,
            prices: [...(group?.prices ?? []), change.price],
        });
        return acc;
    }, new Map<string, { first: number; prices: number[] }>());
    return changes.flatMap((change, index): MailAlertChange[] => {
        if (change.kind !== 'level') return [change];
        const group = groups.get(levelGroupKey(change));
        // 첫 줄이 아니면 첫 줄이 이미 말한다.
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — 모둠은 위에서 모든 선 줄로 만들어 이 줄의 모둠은 항상 있다. `group === undefined`는 타입을 좁히려는 검사다
        if (group === undefined || group.first !== index) return [];
        const [price, ...rest] = [...new Set(group.prices)];
        return [
            rest.length === 0 ? change : { ...change, price, alsoPrices: rest },
        ];
    });
}

function levelGroupKey(change: LevelChange): string {
    return `${change.side}:${change.direction}`;
}

type ZoneChange = Extract<MailAlertChange, { kind: 'plan_zone' }>;
type LevelChange = Extract<MailAlertChange, { kind: 'level' }>;

function isBelowZone(change: MailAlertChange): change is ZoneChange {
    return (
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — 다른 종류의 줄에는 `position`이 없어 아래 비교가 어차피 거짓이다. 이 검사는 타입을 좁히려는 것이다
        change.kind === 'plan_zone' && change.position === 'below_zone'
    );
}

function isSupportDown(change: MailAlertChange): change is LevelChange {
    return (
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — 다른 종류의 줄에는 `side`가 없어 아래 비교가 어차피 거짓이다. 타입을 좁히려는 검사다
        change.kind === 'level' &&
        change.side === 'support' &&
        change.direction === 'down'
    );
}

function isResistanceDown(change: MailAlertChange): change is LevelChange {
    return (
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — 다른 종류의 줄에는 `side`가 없어 아래 비교가 어차피 거짓이다. 타입을 좁히려는 검사다
        change.kind === 'level' &&
        change.side === 'resistance' &&
        change.direction === 'down'
    );
}

function mapChanges(
    changes: readonly TechnicalChange[],
    reference: ChangeReference | null
): MailAlertChange[] {
    return changes.flatMap((change): MailAlertChange[] => {
        switch (change.kind) {
            case 'trend_changed':
                return [{ kind: 'trend', from: change.from, to: change.to }];
            case 'level_crossed':
                return reference === null
                    ? []
                    : [
                          {
                              kind: 'level',
                              side: change.side,
                              direction: change.direction,
                              price: change.price,
                              close: change.close,
                              analyzedAt: reference.analyzedAt,
                          },
                      ];
            case 'plan_position_changed':
                return planChangeOf(change, reference);
            case 'signal_started':
                return [];
            // 메일은 하루(직전 종가→오늘 종가)만 비교하고 계획 변화는 위치(`plan_position_changed`)로 이미 말한다.
            // 계획 경계의 첫 돌파 시각·되돌림(`pastNow`)은 여러 날을 보는 대화 쪽 읽기라 메일 줄로 만들지 않는다.
            case 'plan_level_crossed':
                return [];
        }
    });
}

function planChangeOf(
    change: Extract<TechnicalChange, { kind: 'plan_position_changed' }>,
    reference: ChangeReference | null
): MailAlertChange[] {
    if (reference === null || reference.plan === null) return [];
    const levels = alertablePlanLevels(reference.plan);
    if (change.to === 'no_setup') {
        return change.reason === 'stopped' && levels.invalidation !== null
            ? [
                  {
                      kind: 'plan_stopped',
                      stop: levels.invalidation,
                      close: change.close,
                      analyzedAt: reference.analyzedAt,
                  },
              ]
            : [];
    }
    return levels.entryZone === null
        ? []
        : [
              {
                  kind: 'plan_zone',
                  position: change.to,
                  low: levels.entryZone.low,
                  high: levels.entryZone.high,
                  close: change.close,
                  analyzedAt: reference.analyzedAt,
              },
          ];
}
