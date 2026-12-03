import type { useSymbolModel } from '@/features/symbol-model/model/SymbolModelContext';

/** "분석 설정" 패널이 쓰는 모델·reasoning 상태 — 헤더가 `useSymbolModel()`에서 한 번 읽어 넘긴다. */
export type AnalysisSettings = Pick<
    ReturnType<typeof useSymbolModel>,
    | 'modelId'
    | 'allowedModels'
    | 'unavailableModels'
    | 'handleModelChange'
    | 'reasoning'
    | 'setReasoning'
    | 'canUseReasoning'
    | 'isReasoningSupported'
    | 'openSignupNudge'
>;

/** "메일로 받기" 자리. `SymbolHeaderControls`의 `mailAlertSlot` 참고. */
export type MailAlertSlot = 'button' | 'reserved' | 'none';

/** 모바일 "더보기" 메뉴가 연 패널. 공유 항목은 패널이 아니라 공유 흐름을 바로 시작한다. */
export type SymbolMorePanel = 'holding' | 'settings' | null;
