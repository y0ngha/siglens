'use client';

import { useTranslations } from 'next-intl';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';

interface MobileAuthCtaProps {
    /** `/login`·`/signup` href 뒤에 붙는 쿼리(`?next=…`). 없으면 빈 문자열. */
    readonly authQuery: string;
    readonly onNavigate: () => void;
}

/**
 * 드로어 바닥의 가입·로그인 CTA. 모바일 헤더에서 `회원가입` 버튼을 뺐으므로(좁은 한 줄에
 * 아이콘 넷이 서 있다) 그 진입점이 여기로 온다. 라벨은 헤더 CTA와 **같은 키**다 — 같은
 * 목적지에 다른 문구가 붙으면 안 된다. 내비 **밑**에 두고 `mt-auto`로 바닥에 붙인다.
 *
 * 둘 다 테두리 버튼으로 한 줄에 나란히 둔다. 드로어를 여는 사람이 하려는 일은 이동이라 가입을 채움
 * 버튼으로 세우지 않는다(가입은 선택이다). 한 줄로 두면 바닥 고정 영역이 52px 줄어 내비가 그만큼 더 보인다.
 */
export function MobileAuthCta({ authQuery, onNavigate }: MobileAuthCtaProps) {
    const t = useTranslations('widgets.layout');
    return (
        <div className="mt-auto flex gap-2 border-t border-secondary-700 p-3">
            <Link
                href={`/login${authQuery}`}
                prefetch={false}
                onClick={onNavigate}
                className={cn(BUTTON_OUTLINE, 'min-h-11 flex-1 px-3 text-sm')}
            >
                {t('HeaderUserMenu.e225a6')}
            </Link>
            <Link
                href={`/signup${authQuery}`}
                prefetch={false}
                onClick={onNavigate}
                className={cn(BUTTON_OUTLINE, 'min-h-11 flex-1 px-3 text-sm')}
            >
                {t('HeaderUserMenu.ecb4cc')}
            </Link>
        </div>
    );
}
