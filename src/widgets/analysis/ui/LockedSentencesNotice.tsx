'use client';

import { useTranslations } from 'next-intl';

/**
 * 글에서 잠긴 가격을 말하는 문장을 뺐다는 한 줄(`withoutLockedPrices`). 실제로 뺐을 때만 그린다. 가입 버튼은 같은
 * 화면에 이미 있어 여기 두지 않는다.
 */
export function LockedSentencesNotice() {
    const t = useTranslations('widgets.analysis.panel');
    return <p className="text-xs text-secondary-400">{t('lockedSentences')}</p>;
}
