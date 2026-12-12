import { koreanizeFedSpeakerEvent } from '@/entities/economy/lib/indicatorNameKo';
import {
    buildRemarks,
    matchRemarkRows,
    type RemarkTarget,
    type RemarkWindow,
} from '@/entities/market-article/lib/matchRemarks';
import {
    speakersFromCalendar,
    type RemarkSpeaker,
} from '@/entities/market-article/lib/remarkSpeakers';
import type {
    MarketArticleSource,
    SnapshotRemark,
} from '@/entities/market-article/model';
import type { MarketNewsRow } from '@/entities/market-news/model';

interface BuildSnapshotRemarksInput {
    /** 일정과 무관하게 늘 찾는 인물. */
    fixedSpeakers: readonly RemarkSpeaker[];
    /** 그 글이 다루는 날의 경제 일정(영문 이벤트 이름). 연설 이벤트의 인물이 대상에 더해진다. 없으면 고정 인물만 본다. */
    calendar: readonly { event: string }[];
    /** 후보 기사. 같은 URL은 한 번만 센다. */
    rows: readonly MarketNewsRow[];
    window: RemarkWindow;
    /** 글의 기사 목록(`news`). 발언 기사가 여기 없으면 뒤에 붙는다. */
    sources: readonly MarketArticleSource[];
}

/**
 * 인물 발언 요지를 만든다. 인물 목록은 오늘 일정의 연설 인물 + 고정 인물이다(같은 인물은 일정 쪽이 이긴다: 일정 이름이 붙는다).
 * 기사가 없는 인물은 빠지고 아무도 없으면 `remarks`는 빈 배열이다. 발언 기사는 글의 기사 목록에 이어 붙어 `sourceId`가 그 id다.
 */
export function buildSnapshotRemarks(input: BuildSnapshotRemarksInput): {
    sources: MarketArticleSource[];
    remarks: SnapshotRemark[];
} {
    const fromCalendar: RemarkTarget[] = speakersFromCalendar(
        input.calendar,
        event => koreanizeFedSpeakerEvent(event) ?? event
    ).map(({ speaker, eventKo }) => ({ speaker, eventKo }));
    const taken = new Set(fromCalendar.map(target => target.speaker.key));
    const targets: RemarkTarget[] = [
        ...fromCalendar,
        ...input.fixedSpeakers
            .filter(speaker => !taken.has(speaker.key))
            .map(speaker => ({ speaker, eventKo: null })),
    ];
    return buildRemarks(
        matchRemarkRows(targets, input.rows, input.window),
        input.sources
    );
}
