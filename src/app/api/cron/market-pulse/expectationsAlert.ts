import {
    staleSourceKey,
    type StaleSource,
} from '@/entities/market-expectations/lib/sourceHealth';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { escapeHtml } from '@/shared/lib/escapeHtml';
import type { ExpectationsDeps, OperatorNotifier } from './types';

const SOURCE_LABEL: Readonly<Record<StaleSource['group'], string>> = {
    zq: '연방기금 선물(ZQ)',
    kalshi: 'Kalshi',
    polymarket: 'Polymarket',
    fred: 'FRED',
    cftc: 'CFTC',
    deribit: 'Deribit',
    funding: '무기한 선물 펀딩비',
};

// 운영자 메일은 한국어 고정이다(`snapshotAlert.ts`와 같다). 화면 문구가 아니라 카탈로그 대상이 아니다.
function buildMail(
    stale: readonly StaleSource[]
): Parameters<OperatorNotifier>[0] {
    const lines = [
        '시장 기대 수집에서 아래 소스가 정상 값을 받지 못한 채 기준 시간을 넘겼어요.',
        // 부분마다 재는 소스(FRED)는 빠진 시리즈 이름과 그 시리즈의 시간만 적는다.
        ...stale.map(
            ({ group, part, hours }) =>
                `${SOURCE_LABEL[group]}${part === undefined ? '' : ` ${part}`}: 마지막 정상 이후 ${Math.floor(hours)}시간째`
        ),
        '로그에서 [market-pulse]와 [market-expectations]를 찾아 보세요. 같은 문제로는 하루에 한 번만 알려요.',
    ];
    return {
        subject: '[siglens] 시장 기대 수집에 문제가 이어지고 있어요',
        text: lines.join('\n'),
        html: lines.map(line => `<p>${escapeHtml(line)}</p>`).join(''),
    };
}

interface ReportInput {
    stale: readonly StaleSource[];
    now: Date;
    slot: ExpectationsDeps['alertSlot'];
    notify: OperatorNotifier;
}

/**
 * 기준 시간을 넘긴 소스를 운영자에게 하루 한 통으로 알린다. 던지지 않는다 — 알림 장치의 실패가 수집을 막으면 안 된다.
 *
 * @returns 메일이 수락됐으면 true.
 */
export async function reportStaleSources({
    stale,
    now,
    slot,
    notify,
}: ReportInput): Promise<boolean> {
    if (stale.length === 0) return false;
    try {
        if (!(await slot.claim(now))) return false;
        // 메일이 나가지 못하면 자리를 돌려줘 다음 tick이 다시 시도하게 한다.
        const sent = await notify(buildMail(stale)).catch(() => false);
        if (!sent) await slot.release(now);
        console.log(
            `[market-pulse] alert expectations ${sent ? 'sent' : 'not sent'} (${stale.map(staleSourceKey).join(',')})`
        );
        return sent;
    } catch (error) {
        console.error(
            '[market-pulse] expectations alert failed:',
            redactDbErrorForLog(error)
        );
        return false;
    }
}
