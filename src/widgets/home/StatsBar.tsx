/**
 * 홈 "가격대는 이렇게 정해요" 안의 분석 통계(지표·패턴·스킬 수) 한 줄.
 */

import type { SkillCounts, SkillType } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { buildSkillStats } from '@/shared/lib/skillStats';

/** 규모를 말하는 줄에서 뺀다 — 도구가 하나뿐이라 "1개"가 규모를 말하지 않는다. 총수에는 그대로 센다. */
const OMITTED_STAT: SkillType = 'support_resistance';

interface StatsBarProps {
    /** `countSkillFiles()` 결과 — 종목 페이지 진행 문구·가입 업셀과 같은 소스다. */
    counts: SkillCounts;
}

/**
 * 분석 통계 한 줄 — 시맨틱 list로 한 묶음임을 스크린 리더에 알린다.
 *
 * `list-none`은 Safari/VoiceOver에서 list 의미를 지우므로 `role="list"`를 명시한다.
 *
 * 항목 사이 구분자를 두지 않고 간격(`gap-x-4`)으로만 가른다. 구분자를 항목 앞에 붙이면 좁은 화면에서
 * 줄이 바뀔 때 새 줄이 구분자로 시작한다. 빼는 항목은 `OMITTED_STAT`이다.
 *
 * 홈 가격대 구역(`HomeMethodBand`) 안에서만 쓰인다 — 줄 제목이 왼쪽 정렬이라 통계 줄도 모든 너비에서
 * 왼쪽 정렬이다(가운데 정렬이면 제목과 줄이 어긋난다).
 */
export function StatsBar({ counts }: StatsBarProps) {
    const t = useTranslations('widgets.home');
    // `shared.lib.skillStats.count`는 카운트+라벨이 한 ICU 문자열로 합쳐져
    // 있다(예: `{count}종 보조지표`) — extract.mjs의 동적 키 탐지는 이 파일
    // 안에서 번역자를 직접 호출하는 패턴만 보므로, `stat.key`를 그대로
    // `tStats(...)`에 넣어야 이 네임스페이스가 클라이언트 번들에 실린다.
    const tStats = useTranslations('shared.lib.skillStats');
    const stats = buildSkillStats(counts).filter(
        stat => stat.key !== OMITTED_STAT
    );

    return (
        <ul
            role="list"
            aria-label={t('StatsBar.deac8e')}
            className="flex list-none flex-wrap items-center justify-start gap-x-4 gap-y-1 p-0 text-xs text-secondary-400 tabular-nums"
        >
            {stats.map(stat => (
                <li key={stat.key} className="whitespace-nowrap">
                    {tStats(`count.${stat.key}`, { count: stat.value })}
                </li>
            ))}
        </ul>
    );
}
