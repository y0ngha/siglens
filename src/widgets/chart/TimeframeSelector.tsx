'use client';

/**
 * 차트 타임프레임 선택 컨트롤(무료 티어 제한 반영).
 */

import type { Timeframe } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { TIMEFRAMES } from '@/shared/config/market';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import {
    BUTTON_CHIP_GHOST,
    BUTTON_CHIP_GHOST_SELECTED,
} from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { trackFunnelEvent } from '@/shared/lib/funnel/trackFunnelEvent';
import { timeframeLabel } from '@/shared/lib/timeframeLabel';
import { LockIcon } from '@/shared/ui/StrokeIcons';

interface TimeframeSelectorProps {
    value: Timeframe;
    onChange: (timeframe: Timeframe) => void;
    isFreeTier?: boolean;
    isTierHydrated?: boolean;
    /**
     * 버튼으로 보여줄 타임프레임 — 종목의 시장 프로필 `allowedTimeframes`를 넘긴다(한국 종목에는
     * 4시간, 크립토에는 15·30분·4시간처럼 제공처가 못 주는 프레임이 없어야 빈 차트가 안 나온다).
     * 생략하면 전체(`TIMEFRAMES`).
     */
    timeframes?: readonly Timeframe[];
    /**
     * 잠긴 프레임을 눌렀을 때 부른다(가입 안내 모달을 여는 쪽). 터치 기기에는 `title` 툴팁이
     * 뜨지 않아 왜 바뀌지 않는지 알릴 수단이 이것뿐이다. 선택 값인 이유: 모달을 가진 provider 밖에서도
     * 셀렉터를 쓸 수 있게 — 없으면 퍼널 이벤트만 남는다.
     */
    onLockedClick?: () => void;
}

/**
 * 봉 주기 칩의 크기. 모양은 고스트 칩(`BUTTON_CHIP_GHOST`·`BUTTON_CHIP_GHOST_SELECTED`)이다 — 차트 툴바라 맥락이 이미 조작부라고
 * 말해서 경계를 두지 않는다(DESIGN.md#DS-20). 보이는 높이만 30px로 줄인다 — 이
 * 줄은 차트 탭 첫 뷰포트의 세로를 차트와 나눠 쓰므로 36px 칩이면 그만큼 캔버스가 줄어든다. 누를 높이는 칩
 * 상수가 44px로 넓힌다. 모바일은 일곱 칩이 한 줄을 나눠 쓰도록 `flex-1`·`min-w-0`·좁은 여백이다(320px에서
 * 44px 최소 폭 일곱 개는 들어가지 않는다).
 */
const TIMEFRAME_CHIP_SIZE =
    'h-7.5 min-w-0 flex-1 px-1 text-center sm:min-w-11 sm:flex-none sm:px-3';

export function TimeframeSelector({
    value,
    onChange,
    isFreeTier = false,
    isTierHydrated = true,
    timeframes = TIMEFRAMES,
    onLockedClick,
}: TimeframeSelectorProps) {
    const t = useTranslations('widgets.chart');
    const locale = useResolvedLocale();
    // 티어를 아직 모르는 동안은 진짜 비활성(네이티브 disabled) — 아무 일도 일어나면 안 된다.
    const isPending = !isTierHydrated;
    return (
        <div className="flex w-full items-center gap-1 sm:w-auto">
            {timeframes.map(timeframe => {
                // 무료 등급의 잠긴 프레임. `disabled`가 아니라 `aria-disabled`다 — 네이티브
                // disabled는 클릭 이벤트를 삼켜 "잠긴 프레임을 눌렀다"(가입 퍼널
                // `gate_clicked{timeframe}`)를 셀 수 없다. 보조기술에는 여전히 비활성으로
                // 읽히고, 눌러도 프레임은 바뀌지 않으며 툴팁(회원 전용)은 그대로다. 터치
                // 기기에는 `title` 툴팁이 뜨지 않으므로 `onLockedClick`이 여는 가입 안내가
                // "왜 안 바뀌는지"를 알리는 유일한 피드백이다.
                const isLocked =
                    !isPending && isFreeTier && timeframe !== '1Day';
                const titleOf = (): string | undefined => {
                    if (isPending) return t('TimeframeSelector.fd0418');
                    return isLocked ? t('TimeframeSelector.a4632e') : undefined;
                };
                const handleClick = (): void => {
                    if (isLocked) {
                        trackFunnelEvent('gate_clicked', { gate: 'timeframe' });
                        onLockedClick?.();
                        return;
                    }
                    onChange(timeframe);
                };

                const label = timeframeLabel(timeframe, locale);
                return (
                    <button
                        key={timeframe}
                        type="button"
                        disabled={isPending}
                        aria-disabled={isLocked || undefined}
                        // 잠긴 칩은 이름에 "회원 전용"을 붙인다 — 흐린 글자와 자물쇠만으로는 잠김을 알 수 없다.
                        aria-label={
                            isLocked
                                ? t('TimeframeSelector.lockedLabel', {
                                      v0: label,
                                  })
                                : undefined
                        }
                        title={titleOf()}
                        onClick={handleClick}
                        aria-pressed={timeframe === value}
                        className={cn(
                            timeframe === value
                                ? BUTTON_CHIP_GHOST_SELECTED
                                : BUTTON_CHIP_GHOST,
                            TIMEFRAME_CHIP_SIZE
                        )}
                    >
                        {label}
                        {/* 자물쇠는 칩 오른쪽 위 모서리에 얹는다 — 폭을 쓰면 320~360px에서 일곱 칩이 한 줄에
                            들어가지 않는다. */}
                        {isLocked && (
                            <LockIcon className="absolute top-0 right-0.5 size-2.5" />
                        )}
                    </button>
                );
            })}
        </div>
    );
}
