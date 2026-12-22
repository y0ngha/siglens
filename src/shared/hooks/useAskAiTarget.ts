'use client';

import { useSyncExternalStore } from 'react';
import {
    getAskAiTarget,
    subscribeAskAiTarget,
    type AskAiTarget,
} from '@/shared/lib/askAiTargetStore';

/** 지금 화면이 올려 둔 "AI에게 묻기" 대상. 서버 렌더와 올린 화면이 없을 때는 `null`이다. */
export function useAskAiTarget(): AskAiTarget | null {
    return useSyncExternalStore(
        subscribeAskAiTarget,
        getAskAiTarget,
        () => null
    );
}
