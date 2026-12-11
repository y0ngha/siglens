import 'server-only';
import { runMacroExplainer } from '@y0ngha/siglens-core';
import { revalidateTag } from 'next/cache';
import { DrizzleEconomicCalendarRepository } from '@/entities/economy/api/economicCalendarRepository';
import {
    etDateOf,
    futureWindowEnd,
} from '@/entities/economy/lib/calendarWindow';
import { normalizeIndicatorName } from '@/entities/economy/lib/indicatorNameKo';
import { DrizzleGuideTopicDemandRepository } from '@/entities/guide-topic-demand/api/guideTopicDemandRepository';
import { GUIDE_CACHE_TAG } from '@/entities/guide/api';
import {
    createExplainerAudit,
    EXPLAINER_AUDIT_MODEL,
} from '@/entities/macro-explainer/api/deepseekExplainerAudit';
import { fetchOfficialSource } from '@/entities/macro-explainer/api/fetchOfficialSource';
import { DrizzleGeneratedGuideRepository } from '@/entities/macro-explainer/api/generatedGuideRepository';
import { EXPLAINER_TOPICS } from '@/entities/macro-explainer/lib/explainerTopics';
import { DrizzleMarketIssueRepository } from '@/entities/market-issue/api/marketIssueRepository';
import { marketIssueCacheTag } from '@/entities/market-issue/lib/issueCacheTags';
import { isIndexNowEnabled } from '@/shared/api/indexNow';
import { enqueueIndexNow } from '@/shared/api/indexNowQueue';
import { GUIDE_TOPIC_DEMAND_WINDOW_MS } from '@/shared/config/guideTopicDemand';
import { getDatabaseClient } from '@/shared/db/client';
import { notifyOperator } from '@/shared/email/operatorNotifier';
import type { ExplainerDeps } from './runExplainer';
import type { IssueExplainerDeps } from './runIssueExplainers';

/**
 * 실제 의존성을 엮는다. 호출될 때마다 새로 만든다(요청 사이에 상태를 공유하지 않는다).
 *
 * 다른 모델의 읽기 감사는 DeepSeek 다른 모델(`deepseek-v4.1-flash`, `DEEPSEEK_API_KEY`)이다. 키가 없으면 감사는 늘 실패하고(fail closed) 글은 공개되지 않고
 * 남는다 — `auditModel`이 `null`이라 생성 기록에도 감사 모델이 없다고 적힌다.
 */
export function createExplainerDeps(): ExplainerDeps {
    const { db } = getDatabaseClient();
    const calendar = new DrizzleEconomicCalendarRepository(db);
    const hasAuditKey = (process.env.DEEPSEEK_API_KEY ?? '') !== '';
    return {
        repository: new DrizzleGeneratedGuideRepository(db),
        topics: EXPLAINER_TOPICS,
        loadCalendarBases: async now => {
            const anchorEt = etDateOf(now);
            const events = await calendar.listInRange(
                anchorEt,
                futureWindowEnd(anchorEt),
                'US'
            );
            return [
                ...new Set(
                    events.map(
                        event => normalizeIndicatorName(event.event).base
                    )
                ),
            ];
        },
        loadTopicDemand: now =>
            new DrizzleGuideTopicDemandRepository(db).countSince(
                new Date(now.getTime() - GUIDE_TOPIC_DEMAND_WINDOW_MS)
            ),
        fetchSource: url => fetchOfficialSource(url),
        runExplainer: runMacroExplainer,
        createAudit: sources => createExplainerAudit(sources),
        auditModel: hasAuditKey ? EXPLAINER_AUDIT_MODEL : null,
        revalidate: () => revalidateTag(GUIDE_CACHE_TAG, 'max'),
        // 운영 호스트에서만 제출한다(`isIndexNowEnabled`). 로컬·프리뷰는 대기열도 건드리지 않는다.
        enqueueIndexNow: (entries, now) =>
            isIndexNowEnabled()
                ? enqueueIndexNow(entries, now)
                : Promise.resolve(0),
        notify: notifyOperator,
    };
}

/**
 * 이슈 해설의 의존성. 근거 받기·코어 실행기·읽기 감사는 용어 해설과 같은 것을 쓰고(같은 허용 목록, 같은 감사 모델),
 * 이슈 저장소와 이슈 페이지 태그만 다르다. 호출될 때마다 새로 만든다.
 */
export function createIssueExplainerDeps(): IssueExplainerDeps {
    const { db } = getDatabaseClient();
    return {
        repository: new DrizzleMarketIssueRepository(db),
        fetchSource: url => fetchOfficialSource(url),
        runExplainer: runMacroExplainer,
        createAudit: sources => createExplainerAudit(sources),
        revalidateIssue: slug =>
            revalidateTag(marketIssueCacheTag(slug), 'max'),
        enqueueIndexNow: (entries, now) =>
            isIndexNowEnabled()
                ? enqueueIndexNow(entries, now)
                : Promise.resolve(0),
        notify: notifyOperator,
    };
}
