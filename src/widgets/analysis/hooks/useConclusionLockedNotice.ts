'use client';

import type {
    AnalysisResponse,
    ClusteredKeyLevels,
    TierInfoDepth,
} from '@y0ngha/siglens-core';
import { useState } from 'react';
import { buildConclusionModel, hasLockedRow } from '../utils/conclusionModel';
import { resolveLockedSections } from '../utils/lockedSections';

interface UseConclusionLockedNoticeInput {
    /** "한눈에 보기" 카드가 결과 없이 자리만 잡은 상태(`status="pending"`)인가. */
    pending: boolean;
    /** 카드가 화면에 있는가. 없으면(입력 대기·오류) 잠금 안내도 없다. */
    shown: boolean;
    analysis: AnalysisResponse;
    keyLevels: ClusteredKeyLevels;
    lockedInfoDepth: readonly TierInfoDepth[];
    /**
     * 첫 결과가 오기 전(`pending`) 잠금 안내가 있다고 볼지. 카드가 비회원에게 잠금 안내 자리를 미리 잡는 것
     * (`reserveLockedNotice`)과 같은 값을 넘긴다 — 그래야 결과가 와도 주 버튼 모양이 바뀌지 않는다.
     */
    assumeWhilePending: boolean;
}

/**
 * "한눈에 보기" 카드(`AnalysisConclusionCard`)가 잠금 안내와 채움 버튼 "가입하고 가격대 보기"를 보이는가.
 *
 * 카드와 같은 모델(`buildConclusionModel` + `hasLockedRow`)로 판단한다. 비회원이라도 오늘의 무료 공개로 가격이
 * 열린 결과면 잠긴 행이 없어 `false`다. 결과가 이미 있으면(서버가 그린 분석 포함) 그 결과로 바로 정해져 첫
 * 페인트부터 맞다. 다시 `pending`이 되면 마지막 판단을 유지하고, 결과를 본 적이 없으면 카드가 잠금 안내 자리를
 * 잡는 조건(`assumeWhilePending`)을 따른다.
 *
 * 같은 화면의 다른 가입 유도·주 버튼이 이 값을 읽어 한 화면에 채움 버튼이 둘이 되지 않게 한다.
 */
export function useConclusionLockedNotice({
    pending,
    shown,
    analysis,
    keyLevels,
    lockedInfoDepth,
    assumeWhilePending,
}: UseConclusionLockedNoticeInput): boolean {
    const showsNow = pending
        ? null
        : shown &&
          hasLockedRow(
              buildConclusionModel({
                  analysis,
                  keyLevels,
                  locked: resolveLockedSections(lockedInfoDepth),
              })
          );
    // 마지막으로 본 결과의 판단. 아직 결과를 본 적이 없으면 `null`이라 `assumeWhilePending`을 그때그때 읽는다
    // (tier가 늦게 확정돼 비회원이 되는 순간도 카드의 자리 잡기와 같은 커밋에 반영된다).
    // 첫 값은 지금 판단으로 둬서 마운트 직후 렌더 중 상태 갱신(추가 렌더)이 일어나지 않게 한다.
    const [lastShows, setLastShows] = useState<boolean | null>(showsNow);
    if (showsNow !== null && showsNow !== lastShows) setLastShows(showsNow);
    return showsNow ?? lastShows ?? assumeWhilePending;
}
