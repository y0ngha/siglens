import 'server-only';
import { runMacroExplainer } from '@y0ngha/siglens-core';
import { revalidateTag } from 'next/cache';
import { GUIDE_CACHE_TAG } from '@/entities/guide/api';
import {
    createExplainerAudit,
    EXPLAINER_AUDIT_MODEL,
} from '@/entities/macro-explainer/api/deepseekExplainerAudit';
import { fetchOfficialSource } from '@/entities/macro-explainer/api/fetchOfficialSource';
import { DrizzleGeneratedGuideRepository } from '@/entities/macro-explainer/api/generatedGuideRepository';
import { DrizzleMarketIssueRepository } from '@/entities/market-issue/api/marketIssueRepository';
import { marketIssueCacheTag } from '@/entities/market-issue/lib/issueCacheTags';
import { isIndexNowEnabled } from '@/shared/api/indexNow';
import { enqueueIndexNow } from '@/shared/api/indexNowQueue';
import { getDatabaseClient } from '@/shared/db/client';
import { notifyOperator } from '@/shared/email/operatorNotifier';
import type { IssueExplainerDeps } from './runIssueExplainers';
import type { ExplainerDeps } from './writeTopicExplainer';

/**
 * 용어 해설 일괄 생성(`scripts/explainer/generateAll.ts`)의 의존성을 엮는다. 크론은 쓰지 않는다(크론은 이슈 해설만 만든다,
 * `createIssueExplainerDeps`). 호출될 때마다 새로 만든다.
 *
 * 다른 모델의 읽기 감사는 DeepSeek 다른 모델(`deepseek-v4.1-flash`, `DEEPSEEK_API_KEY`)이다. 키가 없으면 감사는 늘 실패하고(fail closed) 글은 저장되지
 * 않는다.
 */
export function createExplainerDeps(): ExplainerDeps {
    const { db } = getDatabaseClient();
    const hasAuditKey = (process.env.DEEPSEEK_API_KEY ?? '') !== '';
    return {
        repository: new DrizzleGeneratedGuideRepository(db),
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
