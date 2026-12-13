import type { SQL } from 'drizzle-orm';
import { getTableConfig, PgDialect } from 'drizzle-orm/pg-core';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type {
    MailAlertConsentSource,
    MailAlertTopic,
} from '@/entities/mail-alert/model';
import {
    MAIL_ALERT_CONSENT_SOURCE_VALUES,
    MAIL_ALERT_DELIVERY_STATUS_VALUES,
    MAIL_ALERT_TOPIC_KIND_VALUES,
} from '@/shared/db/constants';
import * as schema from '@/shared/db/schema';
import type { MailAlertDeliveryOutcome } from '@/shared/db/types';

const MIGRATION = readFileSync(
    join(process.cwd(), 'drizzle', '0063_mail_alerts.sql'),
    'utf8'
);
/** 발송 기록의 하루 한 통 유니크 인덱스는 0082가 회차(`edition`)를 더해 다시 만들었다. */
const EDITION_MIGRATION = readFileSync(
    join(process.cwd(), 'drizzle', '0082_mail_alert_delivery_edition.sql'),
    'utf8'
);
/** 구독자 신청 화면 CHECK는 0065가 `agent_chat`을 더해 다시 만들었다 — 최신 정의는 그쪽이다. */
const PRICE_ALERTS_MIGRATION = readFileSync(
    join(process.cwd(), 'drizzle', '0065_price_alerts.sql'),
    'utf8'
);
/** 항목 종류 CHECK는 0070이 `symbol_fear_greed`를 더해 다시 만들었다 — 최신 정의는 그쪽이다. */
const SYMBOL_FEAR_GREED_MIGRATION = readFileSync(
    join(
        process.cwd(),
        'drizzle',
        '0070_mail_alert_symbol_fear_greed_topic.sql'
    ),
    'utf8'
);
/** 두 CHECK(신청 화면, 항목 종류)는 0073이 `market_daily`·`market_wrap`을 더해 다시 만들었다 — 최신 정의는 그쪽이다. */
const MARKET_WRAP_MIGRATION = readFileSync(
    join(process.cwd(), 'drizzle', '0073_mail_alert_market_wrap_topic.sql'),
    'utf8'
);
/** CHECK마다 최신 정의가 있는 마이그레이션. 여기 없는 CHECK는 테이블을 만든 0063에 있다. */
const LATEST_CHECK_MIGRATION: Readonly<Record<string, string>> = {
    mail_alert_subscribers_consent_source_check: MARKET_WRAP_MIGRATION,
    mail_alert_topics_kind_check: MARKET_WRAP_MIGRATION,
};
const dialect = new PgDialect();

/** 컴파일 시점에 엔티티 유니온의 모든 값을 키로 강제한다 — 값이 빠지거나 늘면 타입 오류가 난다. */
const ENTITY_CONSENT_SOURCES: Record<MailAlertConsentSource, true> = {
    symbol: true,
    fear_greed: true,
    signal_hub: true,
    settings: true,
    agent_chat: true,
    market_daily: true,
};
const ENTITY_TOPIC_KINDS: Record<MailAlertTopic['kind'], true> = {
    symbol: true,
    signal: true,
    fear_greed: true,
    symbol_fear_greed: true,
    market_wrap: true,
};
const ENTITY_DELIVERY_OUTCOMES: Record<MailAlertDeliveryOutcome, true> = {
    sent: true,
    failed: true,
};

function literals(text: string): string[] {
    return [
        ...(/IN \(([^)]*)\)/.exec(text)?.[1] ?? '').matchAll(/'([^']+)'/g),
    ].map(match => match[1] ?? '');
}

function schemaCheckLiterals(
    table: Parameters<typeof getTableConfig>[0],
    name: string
): string[] {
    const check = getTableConfig(table).checks.find(c => c.name === name);
    return literals(dialect.sqlToQuery(check?.value as SQL).sql);
}

function migrationCheckLiterals(
    name: string,
    migration: string = MIGRATION
): string[] {
    return literals(
        migration
            .split('--> statement-breakpoint')
            .find(statement => statement.includes(`"${name}" CHECK`)) ?? ''
    );
}

describe('알림 메일 스키마 상수', () => {
    it('엔티티 유니온과 DB 허용 값 상수가 같다', () => {
        expect(Object.keys(ENTITY_CONSENT_SOURCES)).toEqual([
            ...MAIL_ALERT_CONSENT_SOURCE_VALUES,
        ]);
        expect(Object.keys(ENTITY_TOPIC_KINDS)).toEqual([
            ...MAIL_ALERT_TOPIC_KIND_VALUES,
        ]);
        expect(
            Object.keys(ENTITY_DELIVERY_OUTCOMES).every(outcome =>
                (
                    MAIL_ALERT_DELIVERY_STATUS_VALUES as readonly string[]
                ).includes(outcome)
            )
        ).toBe(true);
        expect([...MAIL_ALERT_DELIVERY_STATUS_VALUES]).toEqual([
            'pending',
            'sent',
            'failed',
        ]);
    });

    it.each([
        [
            'mail_alert_subscribers_consent_source_check',
            () => schema.mailAlertSubscribers,
            MAIL_ALERT_CONSENT_SOURCE_VALUES,
        ],
        [
            'mail_alert_topics_kind_check',
            () => schema.mailAlertTopics,
            MAIL_ALERT_TOPIC_KIND_VALUES,
        ],
        [
            'mail_alert_deliveries_status_check',
            () => schema.mailAlertDeliveries,
            MAIL_ALERT_DELIVERY_STATUS_VALUES,
        ],
    ] as const)(
        '%s는 스키마와 마이그레이션 SQL 모두 상수와 같은 값을 같은 순서로 적는다',
        (name, table, values) => {
            expect(schemaCheckLiterals(table(), name)).toEqual([...values]);
            expect(
                migrationCheckLiterals(
                    name,
                    LATEST_CHECK_MIGRATION[name] ?? MIGRATION
                )
            ).toEqual([...values]);
        }
    );
});

describe('알림 메일 테이블 구조', () => {
    it('구독자는 주소와 회원 id가 각각 유니크이고 회원 삭제에 연쇄된다', () => {
        const config = getTableConfig(schema.mailAlertSubscribers);
        expect(config.name).toBe('mail_alert_subscribers');
        expect(config.columns.find(c => c.name === 'email')?.isUnique).toBe(
            true
        );
        const userId = config.columns.find(c => c.name === 'user_id');
        expect(userId?.isUnique).toBe(true);
        expect(userId?.notNull).toBe(false);
        expect(config.foreignKeys.map(fk => fk.onDelete)).toEqual(['cascade']);
        expect(
            config.columns.find(c => c.name === 'include_portfolio')?.default
        ).toBe(false);
    });

    it('항목은 (구독자, 종류, 키)가 기본키이고 구독자 삭제에 연쇄된다', () => {
        const config = getTableConfig(schema.mailAlertTopics);
        expect(config.name).toBe('mail_alert_topics');
        expect(
            config.primaryKeys[0]?.columns.map(column => column.name)
        ).toEqual(['subscriber_id', 'kind', 'key']);
        expect(config.foreignKeys.map(fk => fk.onDelete)).toEqual(['cascade']);
    });

    it('발송 기록은 (구독자, 알림 날짜, 회차) 유니크 인덱스로 회차마다 하루 한 통을 지키고 구독자 삭제에 연쇄된다', () => {
        const config = getTableConfig(schema.mailAlertDeliveries);
        expect(config.name).toBe('mail_alert_deliveries');
        const unique = config.indexes.find(
            index =>
                index.config.name ===
                'mail_alert_deliveries_subscriber_date_edition_uidx'
        );
        expect(unique?.config.unique).toBe(true);
        expect(
            unique?.config.columns.map(column =>
                'name' in column ? column.name : ''
            )
        ).toEqual(['subscriber_id', 'alert_date', 'edition']);
        expect(
            config.indexes.some(
                index =>
                    index.config.name ===
                    'mail_alert_deliveries_subscriber_date_uidx'
            )
        ).toBe(false);
        expect(config.foreignKeys.map(fk => fk.onDelete)).toEqual(['cascade']);
    });
});

describe('0082_mail_alert_delivery_edition 마이그레이션', () => {
    it('기존 행을 아침 회차로 두고, 새 유니크 인덱스를 만든 뒤에 옛 인덱스를 지운다', () => {
        expect(EDITION_MIGRATION).toMatch(
            /ADD COLUMN "edition" text DEFAULT 'morning' NOT NULL/
        );
        const created = EDITION_MIGRATION.indexOf(
            'CREATE UNIQUE INDEX "mail_alert_deliveries_subscriber_date_edition_uidx"'
        );
        const dropped = EDITION_MIGRATION.indexOf(
            'DROP INDEX "mail_alert_deliveries_subscriber_date_uidx"'
        );
        expect(created).toBeGreaterThanOrEqual(0);
        expect(dropped).toBeGreaterThan(created);
        expect(EDITION_MIGRATION).not.toMatch(/ALTER TABLE "(?!mail_alert_)/);
        expect(EDITION_MIGRATION).not.toMatch(
            /^(UPDATE|DELETE FROM|INSERT INTO)\b/m
        );
    });
});

describe('0063_mail_alerts 마이그레이션', () => {
    it('세 테이블을 추가만 하고 기존 테이블을 바꾸거나 지우지 않는다', () => {
        expect(MIGRATION.match(/CREATE TABLE "([a-z_]+)"/g)).toEqual([
            'CREATE TABLE "mail_alert_deliveries"',
            'CREATE TABLE "mail_alert_subscribers"',
            'CREATE TABLE "mail_alert_topics"',
        ]);
        expect(MIGRATION).not.toMatch(/\bDROP\b/);
        expect(MIGRATION).not.toMatch(/ALTER TABLE "(?!mail_alert_)/);
        expect(MIGRATION).not.toMatch(/^(UPDATE|DELETE FROM|INSERT INTO)\b/m);
    });
});

describe('0065_price_alerts 마이그레이션의 신청 화면 CHECK', () => {
    it('옛 CHECK를 지우고 agent_chat을 더해 다시 만든다', () => {
        expect(PRICE_ALERTS_MIGRATION).toContain(
            'DROP CONSTRAINT IF EXISTS "mail_alert_subscribers_consent_source_check"'
        );
        expect(
            migrationCheckLiterals(
                'mail_alert_subscribers_consent_source_check',
                PRICE_ALERTS_MIGRATION
            )
        ).toContain('agent_chat');
    });
});

describe('0073_mail_alert_market_wrap_topic 마이그레이션', () => {
    it('두 CHECK만 지우고 다시 만들며 데이터와 다른 테이블은 건드리지 않는다', () => {
        expect(
            MARKET_WRAP_MIGRATION.match(/DROP CONSTRAINT "([a-z_]+)"/g)
        ).toEqual([
            'DROP CONSTRAINT "mail_alert_subscribers_consent_source_check"',
            'DROP CONSTRAINT "mail_alert_topics_kind_check"',
        ]);
        expect(
            MARKET_WRAP_MIGRATION.match(/ADD CONSTRAINT "([a-z_]+)"/g)
        ).toEqual([
            'ADD CONSTRAINT "mail_alert_subscribers_consent_source_check"',
            'ADD CONSTRAINT "mail_alert_topics_kind_check"',
        ]);
        expect(MARKET_WRAP_MIGRATION).not.toMatch(
            /ALTER TABLE "(?!mail_alert_)/
        );
        expect(MARKET_WRAP_MIGRATION).not.toMatch(
            /^(UPDATE|DELETE FROM|INSERT INTO|CREATE TABLE)\b/m
        );
    });

    it('옛 값을 모두 남기고 새 값만 더한다(이미 저장된 행이 CHECK에 걸리지 않는다)', () => {
        expect(
            migrationCheckLiterals(
                'mail_alert_subscribers_consent_source_check',
                MARKET_WRAP_MIGRATION
            )
        ).toEqual([
            ...migrationCheckLiterals(
                'mail_alert_subscribers_consent_source_check',
                PRICE_ALERTS_MIGRATION
            ),
            'market_daily',
        ]);
        expect(
            migrationCheckLiterals(
                'mail_alert_topics_kind_check',
                MARKET_WRAP_MIGRATION
            )
        ).toEqual([
            ...migrationCheckLiterals(
                'mail_alert_topics_kind_check',
                SYMBOL_FEAR_GREED_MIGRATION
            ),
            'market_wrap',
        ]);
    });
});
