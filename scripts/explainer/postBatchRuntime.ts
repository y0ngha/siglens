/**
 * 운영(원격) DB에 새 글을 쓴 실행의 뒤 단계(무효화 → 퍼지 → 데우기 → IndexNow)를 실제 의존성으로 돌린다. 일괄 생성
 * (`generateAll.ts`)과 Claude 초안 저장(`storeDrafts.ts`)이 함께 쓴다. 단계의 순서·중단 규칙은 `scripts/lib/postBatch.ts`.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { isIndexNowEnabled, submitIndexNow } from '@/shared/api/indexNow';
import { SITE_URL } from '@/shared/lib/seo';
import type { TopicBatchOutcome } from '../lib/generateAllExplainers';
import {
    CDN_HTML_TAG,
    runPostBatch,
    type CdnPurgeResult,
} from '../lib/postBatch';

const execFileAsync = promisify(execFile);

const USER_AGENT = 'SiglensBot/1.0 (+https://siglens.io)';

async function purgeCdn(): Promise<CdnPurgeResult> {
    if (!process.env.CF_API_TOKEN || !process.env.CF_ZONE_ID) return 'skipped';
    try {
        await execFileAsync('bash', [
            'scripts/purge-cdn-cache.sh',
            CDN_HTML_TAG,
        ]);
        return 'done';
    } catch {
        return 'failed';
    }
}

/** @returns 모든 단계가 통과했으면 true */
export function runPostBatchForReal(
    outcomes: readonly TopicBatchOutcome[]
): Promise<boolean> {
    return runPostBatch(
        outcomes,
        {
            siteUrl: SITE_URL,
            cronSecret: process.env.CRON_SECRET,
            dryRun: false,
        },
        {
            fetch: (url, init) =>
                fetch(url, {
                    ...init,
                    headers: { 'user-agent': USER_AGENT, ...init?.headers },
                }),
            fetchText: async url => {
                const response = await fetch(url, {
                    headers: { 'user-agent': USER_AGENT },
                });
                return { status: response.status, body: await response.text() };
            },
            purgeCdn,
            isIndexNowEnabled,
            submitIndexNow: urls => submitIndexNow(urls),
            sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
            log: line => console.log(line),
        }
    );
}
