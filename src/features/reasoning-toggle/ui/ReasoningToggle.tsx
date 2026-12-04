'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import { InfoTooltip } from '@/shared/ui/InfoTooltip';
import { Switch } from '@/shared/ui/Switch';
import { getReasoningSwitchMode } from '../lib/reasoningSwitchMode';
import { REASONING_FEATURE_LABEL_KEY } from '../model/reasoningFeature';

interface ReasoningToggleProps {
    /** 회원이 저장해 둔 토글 값. */
    checked: boolean;
    /** 회원이 스위치를 뒤집을 때 새 값으로 부른다. */
    onChange: (value: boolean) => void;
    /**
     * 회원이라 기능을 쓸 수 있는지. `false`여도 스위치를 숨기지 않고 잠긴 모양으로
     * 그린다 — 툴팁과 가입 넛지로 기능을 알게 하려는 것이다.
     */
    canUse: boolean;
    /** 잠긴 스위치(`canUse=false`)를 누르면 `onChange` 대신 부른다. 호출자가 가입 넛지를 연다. */
    onLockedClick?: () => void;
    /** 조작이 무의미할 때(추론 미지원 모델). `canUse`보다 우선하며 클릭이 아무 일도 하지 않는다. */
    disabled?: boolean;
    /** 바깥 래퍼에 덧붙일 클래스. */
    className?: string;
}

/**
 * 상세 분석(reasoning) 토글. 종목 분석 요청마다 `reasoning` 값을 싣는다.
 * 등급과 무관하게 항상 그린다 — 회원은 자유롭게 켜고 끄고, 비회원은 잠긴 스위치를
 * 누르면 토글 대신 가입 넛지가 열린다.
 */
export function ReasoningToggle({
    checked,
    onChange,
    canUse,
    onLockedClick,
    disabled = false,
    className,
}: ReasoningToggleProps) {
    const t = useTranslations('features.reasoning-toggle');
    const tA11y = useTranslations('features.reasoning-toggle.a11y');
    const mode = getReasoningSwitchMode({ canUse, disabled });
    // 비회원은 서버에서도 추론이 꺼진다 — 회원 시절 저장값(`checked`)이 남아 있어도 OFF로 보인다.
    const effectiveChecked = canUse && checked;
    const featureLabel = tA11y(REASONING_FEATURE_LABEL_KEY);
    // locked는 눌러도 뒤집히지 않으므로 접근성 이름이 그 이유("가입하면 사용")를 말해야 한다.
    // disabled는 가입해도 열리지 않으므로 그 약속을 하지 않고 일반 이름을 쓴다.
    const ariaLabel =
        mode === 'locked'
            ? tA11y('signupPrompt', { v0: featureLabel })
            : tA11y('toggleAria', { v0: featureLabel });

    // `Switch`는 뒤집힌 값을 넘기지만 여기서는 모드가 결과를 정한다. locked는 가입 넛지를 연다.
    // disabled는 네이티브 비활성이라 이 함수까지 오지 않는다.
    const handleCheckedChange = (): void => {
        if (mode === 'locked') {
            onLockedClick?.();
            return;
        }
        onChange(!checked);
    };

    return (
        <div className={cn('flex items-center gap-1.5', className)}>
            <span className="text-xs whitespace-nowrap text-secondary-400">
                {featureLabel}
            </span>
            <InfoTooltip>
                <p className="mb-1">{t('ReasoningToggle.3592be')}</p>
                <p className="mb-1">{t('ReasoningToggle.ddf353')}</p>
                <p>{t('ReasoningToggle.c48ae3')}</p>
            </InfoTooltip>
            {/* 잠김은 스위치 앞에 글자로도 보인다. 낮춘 트랙만으로는 "꺼져 있다"로 읽힌다. 접근성 이름("가입하면
                사용")이 같은 뜻을 이미 말하므로 화면 낭독기에는 숨긴다. */}
            {mode === 'locked' && (
                <span
                    aria-hidden="true"
                    className="ml-auto text-xs whitespace-nowrap text-secondary-400"
                >
                    {t('ReasoningToggle.membersOnly')}
                </span>
            )}
            {/* locked는 클릭하면 넛지가 열리는 조작 가능한 상태라 비활성으로 두지 않는다. 잠김은 낮춘 트랙·썸 색과
                접근성 이름("가입하면 사용")이 알린다. */}
            <Switch
                checked={effectiveChecked}
                onCheckedChange={handleCheckedChange}
                ariaLabel={ariaLabel}
                disabled={mode === 'disabled'}
                locked={mode === 'locked'}
            />
        </div>
    );
}
