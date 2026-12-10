import type { SQL } from 'drizzle-orm';
import { getTableConfig, PgDialect } from 'drizzle-orm/pg-core';
import {
    MARKET_ISSUE_STAGE_VALUES,
    MARKET_ISSUE_STATUS_VALUES,
    MARKET_ISSUE_TOPIC_VALUES,
    MARKET_NEWS_SCOPE_VALUES,
} from '@/shared/db/constants';
import * as schema from '@/shared/db/schema';
import MIGRATION from '../../../../drizzle/0075_market_issues.sql?raw';
import CRYPTO_MIGRATION from '../../../../drizzle/0077_market_issue_topic_crypto.sql?raw';

const dialect = new PgDialect();

function literals(text: string): string[] {
    return [
        ...(/IN \(([^)]*)\)/.exec(text)?.[1] ?? '').matchAll(/'([^']+)'/g),
    ].map(match => match[1] ?? '');
}

function schemaCheck(
    table: Parameters<typeof getTableConfig>[0],
    name: string
): string {
    const check = getTableConfig(table).checks.find(c => c.name === name);
    return dialect.sqlToQuery(check?.value as SQL).sql;
}

/**
 * 제약의 **현재** 정의: 마이그레이션을 적용 순서의 반대로 훑어 그 제약을 ADD하거나 만든 마지막 문장이다.
 * 주제 제약은 0077이 `crypto`를 더하며 다시 만들었으므로 0075의 옛 정의를 읽으면 안 된다.
 */
function migrationCheck(name: string): string {
    for (const sql of [CRYPTO_MIGRATION, MIGRATION]) {
        const chunk = sql
            .split(/,\n|;--> statement-breakpoint\n/)
            .find(
                part =>
                    part.includes(`CONSTRAINT "${name}" CHECK`) &&
                    !part.includes('DROP CONSTRAINT')
            );
        if (chunk !== undefined) return chunk;
    }
    return '';
}

describe('주요 이슈 허용 값 상수', () => {
    it.each([
        [
            schema.marketNews,
            'market_news_scope_check',
            MARKET_NEWS_SCOPE_VALUES,
        ],
        [
            schema.marketNews,
            'market_news_topic_check',
            MARKET_ISSUE_TOPIC_VALUES,
        ],
        [
            schema.marketIssues,
            'market_issues_topic_check',
            MARKET_ISSUE_TOPIC_VALUES,
        ],
        [
            schema.marketIssues,
            'market_issues_stage_check',
            MARKET_ISSUE_STAGE_VALUES,
        ],
        [
            schema.marketIssues,
            'market_issues_status_check',
            MARKET_ISSUE_STATUS_VALUES,
        ],
        [
            schema.marketIssueEvents,
            'market_issue_events_stage_check',
            MARKET_ISSUE_STAGE_VALUES,
        ],
    ] as const)(
        '%#: %s는 스키마와 마이그레이션 SQL 모두 상수와 같은 값을 같은 순서로 적는다',
        (table, name, values) => {
            expect(literals(schemaCheck(table, name))).toEqual([...values]);
            expect(literals(migrationCheck(name))).toEqual([...values]);
        }
    );
});

describe('주요 이슈 테이블 구조', () => {
    it('market_issue_articles의 PK는 (issue_id, news_id)다', () => {
        const [pk] = getTableConfig(schema.marketIssueArticles).primaryKeys;
        expect(pk?.columns.map(c => c.name)).toEqual(['issue_id', 'news_id']);
    });

    it('market_issues.slug는 유일하다', () => {
        const slug = getTableConfig(schema.marketIssues).columns.find(
            c => c.name === 'slug'
        );
        expect(slug?.isUnique).toBe(true);
    });

    it('market_news의 새 열은 모두 NULL을 허용한다(기존 행·분석 전 행)', () => {
        const columns = getTableConfig(schema.marketNews).columns.filter(c =>
            ['scope', 'topic', 'event_key'].includes(c.name)
        );
        expect(columns.map(c => [c.name, c.notNull])).toEqual([
            ['scope', false],
            ['topic', false],
            ['event_key', false],
        ]);
    });

    it('event_key 인덱스는 NULL이 아닌 행만 담는다', () => {
        const index = getTableConfig(schema.marketNews).indexes.find(
            i => i.config.name === 'market_news_event_key_published_at_idx'
        );
        expect(index?.config.where).toBeDefined();
        expect(MIGRATION).toContain(
            'WHERE "market_news"."event_key" IS NOT NULL'
        );
    });
});
