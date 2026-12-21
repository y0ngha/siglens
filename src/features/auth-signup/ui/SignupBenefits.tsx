import { useLocale, useTranslations } from 'next-intl';
// 기능 이름의 단일 소스는 reasoning-toggle이 소유한다.
import { REASONING_FEATURE_LABEL_KEY } from '@/features/reasoning-toggle/model/reasoningFeature';
import { resolveLocale } from '@/shared/i18n/locales';
import { timeframeLabel } from '@/shared/lib/timeframeLabel';
import { CheckIcon } from '@/shared/ui/StrokeIcons';
import { signupBenefits, type SignupBenefit } from '../lib/signupBenefits';

const HEADING_ID = 'signup-benefits-heading';

/**
 * 가입 화면의 "회원 혜택" 목록. 짧은 항목을 한 줄에 둘씩 흘려 두 줄 안에 담는다. 가입하러 온 사람이 할 일은
 * 가입 버튼을 누르는 것이라, 혜택이 길게 늘어서 Google 버튼과 이메일 입력을 첫 화면 밖으로 밀지 않게 한다.
 * 서버 컴포넌트라 크롤러와 JS 없는 환경의 HTML에도 실린다.
 * 항목은 등급 설정에서 계산하므로(`signupBenefits`) 무료와 차이가 없어진 항목은 저절로 빠진다.
 * 숫자와 이름은 모두 ICU 인자로 넣는다. 목록이 비면 아무것도 그리지 않는다.
 */
export function SignupBenefits() {
    const t = useTranslations('features.auth-signup.SignupBenefits');
    const tReasoning = useTranslations('features.reasoning-toggle.a11y');
    const locale = resolveLocale(useLocale());

    const benefits = signupBenefits();
    if (benefits.length === 0) return null;

    function text(benefit: SignupBenefit): string {
        switch (benefit.kind) {
            case 'levels':
                return t('levels');
            case 'timeframes':
                return t('timeframes', {
                    from: timeframeLabel(benefit.from, locale),
                    to: timeframeLabel(benefit.to, locale),
                });
            case 'detail':
                return t('detail', {
                    feature: tReasoning(REASONING_FEATURE_LABEL_KEY),
                });
            case 'models':
                return t('models', { count: benefit.count });
            case 'emailReport':
                return t('emailReport');
            case 'agent':
                return t('agent');
            case 'watchlist':
                return t('watchlist', { max: benefit.max });
        }
    }

    return (
        <section aria-labelledby={HEADING_ID} className="mb-5">
            {/* 제목은 영역 이름으로만 남긴다. 보이는 제목 줄까지 두면 390px 화면에서 Google 버튼과 이메일 입력이
                첫 화면 밖으로 밀린다. */}
            <h2 id={HEADING_ID} className="sr-only">
                {t('heading')}
            </h2>
            {/* 두 열 그리드라 체크 표시가 두 줄로 곧게 선다. 줄바꿈 흐름(flex-wrap)이면 폭에 따라 1/2/1개로 짝이
                갈리고 체크가 어긋났다. 순서는 `signupBenefits()`가 정하므로 순서가 바뀌어도 모양은 그대로다. */}
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-secondary-300">
                {benefits.map(benefit => (
                    <li key={benefit.kind} className="flex items-start gap-2">
                        {/* 글자가 두 줄이 되어도 체크는 첫 줄에 맞춘다(text-sm 줄 높이 20px의 가운데). */}
                        <CheckIcon className="mt-0.5 size-4 shrink-0 text-primary-400" />
                        <span className="min-w-0 wrap-anywhere">
                            {text(benefit)}
                        </span>
                    </li>
                ))}
            </ul>
        </section>
    );
}
