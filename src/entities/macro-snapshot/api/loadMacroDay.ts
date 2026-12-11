import 'server-only';
import { findCoMovements } from '@/entities/macro-snapshot/lib/coMovement';
import { MACRO_SLOT_MS } from '@/shared/config/macroPulse';
import { getDatabaseClient } from '@/shared/db/client';
import { DrizzleMacroSnapshotRepository } from './macroSnapshotRepository';

/**
 * `[from, to)` 구간의 같이 움직인 슬롯. 첫 슬롯의 변화를 재려면 바로 앞 슬롯이 필요해 한 슬롯 앞에서부터 읽는다.
 * 읽기 실패는 던진다 — 호출한 도구가 "데이터 없음"과 구분해 알린다(SERVER.md#SA-18).
 */
export async function loadCoMovementsBetween(from: Date, to: Date) {
    const repository = new DrizzleMacroSnapshotRepository(
        getDatabaseClient().db
    );
    const rows = await repository.readAllInstruments(
        new Date(from.getTime() - MACRO_SLOT_MS),
        to
    );
    return findCoMovements(rows, from);
}
