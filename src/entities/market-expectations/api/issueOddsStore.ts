import 'server-only';
import type {
    IssueOddsLink,
    IssueOddsLinks,
} from '@/entities/market-expectations/lib/issueOddsMatch';
import { SECONDS_PER_DAY } from '@/shared/config/time';
import {
    readRedisRecord,
    touchRedisRecord,
    writeRedisRecord,
} from './expectationRedis';

/**
 * 이슈 → 사건 확률 이음의 보관소(Redis). 이슈는 기사가 이어지는 한 며칠이고 계속 열려 있을 수 있어서(마지막 기사 48시간 뒤에야
 * 내려간다) 쓸 때의 TTL만으로는 이음이 이슈보다 먼저 사라진다. 이음이 그대로여서 쓰지 않는 tick은 `touch`로 TTL만 다시
 * 건다 — 그래서 3일은 이슈의 최대 수명이 아니라 "크론이 3일 동안 멈춰도 이음이 남는" 여유다. 키가 없으면 이은 시장이
 * 없다는 뜻이다(읽기 실패와 같이 빈 목록으로 읽는다).
 */
const ISSUE_ODDS_TTL_SECONDS = 3 * SECONDS_PER_DAY;

const issueOddsKey = (slug: string): string => `mx:issue-odds:v1:${slug}`;

export interface IssueOddsStore {
    read(slug: string): Promise<IssueOddsLinks | null>;
    write(slug: string, value: IssueOddsLinks): Promise<boolean>;
    /** 값은 그대로 두고 TTL만 다시 건다. 이음이 그대로인 이슈가 활성인 동안 키가 만료되지 않게 한다. */
    touch(slug: string): Promise<boolean>;
}

function isLink(value: unknown): value is IssueOddsLink {
    return (
        typeof value === 'object' &&
        value !== null &&
        'source' in value &&
        'subject' in value &&
        'question' in value &&
        typeof value.subject === 'string' &&
        typeof value.question === 'string' &&
        typeof value.source === 'string'
    );
}

export const redisIssueOddsStore: IssueOddsStore = {
    async read(slug) {
        const record = await readRedisRecord(issueOddsKey(slug));
        if (
            record === null ||
            typeof record.updatedAt !== 'string' ||
            !Array.isArray(record.links)
        ) {
            return null;
        }
        // 화면이 질문을 그대로 보이므로 항목마다 모양을 확인한다(모양이 다른 항목은 버린다).
        return {
            updatedAt: record.updatedAt,
            links: record.links.filter(isLink),
        };
    },
    write(slug, value) {
        return writeRedisRecord(
            issueOddsKey(slug),
            value,
            ISSUE_ODDS_TTL_SECONDS
        );
    },
    touch(slug) {
        return touchRedisRecord(issueOddsKey(slug), ISSUE_ODDS_TTL_SECONDS);
    },
};
