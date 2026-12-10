import type { SQL } from 'drizzle-orm';
import { getTableConfig, PgDialect } from 'drizzle-orm/pg-core';
import {
    MARKET_ARTICLE_KIND_VALUES,
    MARKET_ARTICLE_MARKET_VALUES,
    MARKET_ARTICLE_STATUS_VALUES,
} from '@/shared/db/constants';
import * as schema from '@/shared/db/schema';
import MIGRATION from '../../../../drizzle/0071_market_articles.sql?raw';

const dialect = new PgDialect();

function literals(text: string): string[] {
    return [
        ...(/IN \(([^)]*)\)/.exec(text)?.[1] ?? '').matchAll(/'([^']+)'/g),
    ].map(match => match[1] ?? '');
}

function schemaCheck(name: string): string {
    const check = getTableConfig(schema.marketArticles).checks.find(
        c => c.name === name
    );
    return dialect.sqlToQuery(check?.value as SQL).sql;
}

function migrationCheck(name: string): string {
    return (
        MIGRATION.split('\n').find(line =>
            line.includes(`CONSTRAINT "${name}" CHECK`)
        ) ?? ''
    );
}

describe('market_articles 허용 값 상수', () => {
    it.each([
        ['market_articles_kind_check', MARKET_ARTICLE_KIND_VALUES],
        ['market_articles_market_check', MARKET_ARTICLE_MARKET_VALUES],
        ['market_articles_status_check', MARKET_ARTICLE_STATUS_VALUES],
    ] as const)(
        '%s는 스키마와 마이그레이션 SQL 모두 상수와 같은 값을 같은 순서로 적는다',
        (name, values) => {
            expect(literals(schemaCheck(name))).toEqual([...values]);
            expect(literals(migrationCheck(name))).toEqual([...values]);
        }
    );
});

describe('market_articles 테이블 구조', () => {
    const config = getTableConfig(schema.marketArticles);
    const columnNames = (
        index: (typeof config.indexes)[number] | undefined
    ): string[] =>
        (index?.config.columns ?? []).map(column =>
            'name' in column ? (column.name ?? '') : ''
        );

    it('(kind, market, slug, locale) 유니크 인덱스가 upsert 충돌 대상이다', () => {
        const unique = config.indexes.find(
            index =>
                index.config.name ===
                'market_articles_kind_market_slug_locale_uidx'
        );
        expect(unique?.config.unique).toBe(true);
        expect(columnNames(unique)).toEqual([
            'kind',
            'market',
            'slug',
            'locale',
        ]);
    });

    it('허브 조회용 (market, kind, locale, session_date desc) 인덱스가 있다', () => {
        const recent = config.indexes.find(
            index => index.config.name === 'market_articles_recent_idx'
        );
        expect(columnNames(recent)).toEqual([
            'market',
            'kind',
            'locale',
            'session_date',
        ]);
        expect(MIGRATION).toContain('"session_date" DESC');
    });

    it('색인 여부와 시도 횟수의 기본값은 false와 0이다(안전한 쪽)', () => {
        const byName = new Map(config.columns.map(c => [c.name, c]));
        expect(byName.get('indexable')?.default).toBe(false);
        expect(byName.get('attempts')?.default).toBe(0);
        expect(byName.get('indexable')?.notNull).toBe(true);
    });

    it('서술이 없는 상태(data_only, failed)를 위해 서술 관련 열만 null을 허용한다', () => {
        const nullable = config.columns
            .filter(c => !c.notNull)
            .map(c => c.name)
            .toSorted();
        expect(nullable).toEqual(
            [
                'summary',
                'narrative',
                'model',
                'prompt_version',
                'published_at',
            ].toSorted()
        );
    });

    it('개인 식별 정보 FK가 없다(users 참조 없음)', () => {
        expect(config.foreignKeys).toEqual([]);
    });
});

describe('0071_market_articles 마이그레이션', () => {
    it('테이블 하나와 인덱스 둘만 만든다(기존 객체·데이터는 건드리지 않는다)', () => {
        expect(MIGRATION.match(/CREATE TABLE "([a-z_]+)"/g)).toEqual([
            'CREATE TABLE "market_articles"',
        ]);
        expect(MIGRATION.match(/CREATE (UNIQUE )?INDEX/g)).toHaveLength(2);
        expect(MIGRATION).not.toMatch(
            /\b(DROP|ALTER|UPDATE|DELETE FROM|INSERT INTO|TRUNCATE)\b/
        );
    });
});
