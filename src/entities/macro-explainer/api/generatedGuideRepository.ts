import 'server-only';
import { and, eq, gte, isNotNull, isNull, sql } from 'drizzle-orm';
import {
    explainerAttempts,
    guideEntries,
    guideEntryContents,
} from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import type { GeneratedGuideInput } from '../lib/buildGeneratedGuide';
import { normalizeExplainerName } from '../lib/explainerTopicNames';
import type { ExistingGuideNames } from '../lib/explainerTopicNames';
import type { ExplainerOutcome, PublishedExplainer } from '../model';

/** 생성 해설이 사는 분류와 목록 안 순서(같으면 slug순). */
const GENERATED_CATEGORY = 'macro';
const GENERATED_SORT_ORDER = 100;

/** 시도 사유로 저장하는 줄 수·길이 상한(비밀 없이 사람이 읽는 몇 줄). */
const MAX_REASON_LINES = 5;
const MAX_REASON_LENGTH = 300;

export interface InsertGeneratedInput {
    readonly guide: GeneratedGuideInput;
    /** 다른 모델의 감사를 통과한 시각. 없으면 공개되지 않는다. */
    readonly auditPassedAt: Date | null;
    readonly now: Date;
}

/**
 * 생성 해설(`guide_entries.origin = 'generated'`)과 시도 기록의 저장소.
 *
 * 시드 스크립트는 `origin = 'seed'` 행만 만지고, 이 저장소는 `generated` 행과 `explainer_attempts`만 쓴다.
 * 읽기 경로(`loadGuideCatalog`)는 두 출처를 한 표에서 함께 읽는다.
 */
export class DrizzleGeneratedGuideRepository {
    constructor(private readonly db: SiglensDatabase) {}

    /** 가이드에 이미 있는 항목(출처·공개 여부와 무관)의 slug와 정규화한 제목·별칭. 중복 주제를 거르는 데 쓴다. */
    async loadExistingNames(): Promise<ExistingGuideNames> {
        const [entries, contents] = await Promise.all([
            this.db.select({ slug: guideEntries.slug }).from(guideEntries),
            this.db
                .select({
                    title: guideEntryContents.title,
                    aliases: guideEntryContents.aliases,
                })
                .from(guideEntryContents)
                .where(eq(guideEntryContents.locale, DEFAULT_LOCALE)),
        ]);
        return {
            slugs: new Set(entries.map(entry => entry.slug)),
            names: new Set(
                contents.flatMap(content =>
                    [content.title, ...content.aliases].map(
                        normalizeExplainerName
                    )
                )
            ),
        };
    }

    /** 주제 키 → 시도 횟수(일괄 생성이 남긴 기록. 운영자가 어떤 주제가 몇 번 실패했는지 볼 때 읽는다). */
    async loadAttempts(): Promise<Map<string, number>> {
        const rows = await this.db
            .select({
                topicKey: explainerAttempts.topicKey,
                attempts: explainerAttempts.attempts,
            })
            .from(explainerAttempts);
        return new Map(rows.map(row => [row.topicKey, row.attempts]));
    }

    /** 시도를 한 번 센다. 결과와 사유 몇 줄(비밀 없음)은 마지막 값으로 덮어쓴다. */
    async recordAttempt(
        topicKey: string,
        outcome: ExplainerOutcome,
        reasons: readonly string[],
        now: Date
    ): Promise<void> {
        const lastReasons = reasons
            .slice(0, MAX_REASON_LINES)
            .map(reason => reason.slice(0, MAX_REASON_LENGTH));
        await this.db
            .insert(explainerAttempts)
            .values({
                topicKey,
                attempts: 1,
                lastAttemptAt: now,
                lastOutcome: outcome,
                lastReasons,
            })
            .onConflictDoUpdate({
                target: explainerAttempts.topicKey,
                set: {
                    attempts: sql`${explainerAttempts.attempts} + 1`,
                    lastAttemptAt: now,
                    lastOutcome: outcome,
                    lastReasons,
                },
            });
    }

    /**
     * 생성 해설 한 편을 넣는다(항목 행 + ko 본문 행, 한 트랜잭션). slug가 이미 있으면 아무것도 쓰지 않고 `false`다
     * — 시드 글이든 이전 생성 글이든 덮어쓰지 않는다.
     */
    async insertGenerated(input: InsertGeneratedInput): Promise<boolean> {
        const { guide, auditPassedAt, now } = input;
        return this.db.transaction(async tx => {
            const inserted = await tx
                .insert(guideEntries)
                .values({
                    slug: guide.slug,
                    category: GENERATED_CATEGORY,
                    sortOrder: GENERATED_SORT_ORDER,
                    related: [...guide.related],
                    origin: 'generated',
                    generatedAt: now,
                    auditPassedAt,
                    generation: guide.generation,
                    updatedAt: now,
                })
                .onConflictDoNothing({ target: guideEntries.slug })
                .returning({ slug: guideEntries.slug });
            if (inserted.length === 0) return false;
            await tx.insert(guideEntryContents).values({
                slug: guide.slug,
                locale: DEFAULT_LOCALE,
                title: guide.title,
                aliases: [...guide.aliases],
                summary: guide.summary,
                seoTitle: guide.seoTitle,
                seoDescription: guide.seoDescription,
                demoCaption: null,
                bodyMd: guide.bodyMd,
                faq: [],
                // 생성 글의 본문 해시는 쓰지 않는다(시드 스크립트가 비교하는 값이다).
                contentHash: 'generated',
                updatedAt: now,
            });
            return true;
        });
    }

    /**
     * 가장 최근에 만든 생성 해설의 본문(최신이 먼저). 새 해설이 직전 해설과 너무 닮았는지 보는 근접 중복 점검의 재료다.
     * 내려간 글과 감사를 통과하지 못한 글도 포함한다 — 틀만 남은 글인지는 공개 여부와 무관하다.
     */
    async listRecentGeneratedBodies(limit: number): Promise<string[]> {
        const rows = await this.db
            .select({ bodyMd: guideEntryContents.bodyMd })
            .from(guideEntries)
            .innerJoin(
                guideEntryContents,
                and(
                    eq(guideEntryContents.slug, guideEntries.slug),
                    eq(guideEntryContents.locale, DEFAULT_LOCALE)
                )
            )
            .where(eq(guideEntries.origin, 'generated'))
            .orderBy(sql`${guideEntries.generatedAt} desc`)
            .limit(limit);
        return rows.map(row => row.bodyMd);
    }

    /** `since` 이후 만들어졌고 감사를 통과했으며 아직 내려가지 않은 생성 해설(주간 발행 목록). 최신이 먼저. */
    async listPublishedSince(since: Date): Promise<PublishedExplainer[]> {
        const rows = await this.db
            .select({
                slug: guideEntries.slug,
                title: guideEntryContents.title,
                generatedAt: guideEntries.generatedAt,
            })
            .from(guideEntries)
            .innerJoin(
                guideEntryContents,
                and(
                    eq(guideEntryContents.slug, guideEntries.slug),
                    eq(guideEntryContents.locale, DEFAULT_LOCALE)
                )
            )
            .where(
                and(
                    eq(guideEntries.origin, 'generated'),
                    gte(guideEntries.generatedAt, since),
                    // 감사를 통과한 글만 공개된다. 통과하지 못한 글은 따로 알린다(공개 주소가 없다).
                    isNotNull(guideEntries.auditPassedAt),
                    isNull(guideEntries.unpublishedAt)
                )
            )
            .orderBy(sql`${guideEntries.generatedAt} desc`);
        return rows.flatMap(row =>
            row.generatedAt === null
                ? []
                : [
                      {
                          slug: row.slug,
                          title: row.title,
                          generatedAt: row.generatedAt,
                      },
                  ]
        );
    }

    /**
     * `since` 이후 만들어졌고 공개됐지만(감사 통과, 내리지 않음) SEO 점검에 걸려 noindex인 생성 해설. 읽기 경로는 같은
     * 기록(`generation.seo.reasons`)으로 robots와 sitemap을 정한다. 주간 운영 메일이 센다.
     */
    async listNoindexSince(
        since: Date
    ): Promise<{ slug: string; title: string; generation: unknown }[]> {
        return this.db
            .select({
                slug: guideEntries.slug,
                title: guideEntryContents.title,
                generation: guideEntries.generation,
            })
            .from(guideEntries)
            .innerJoin(
                guideEntryContents,
                and(
                    eq(guideEntryContents.slug, guideEntries.slug),
                    eq(guideEntryContents.locale, DEFAULT_LOCALE)
                )
            )
            .where(
                and(
                    eq(guideEntries.origin, 'generated'),
                    gte(guideEntries.generatedAt, since),
                    isNotNull(guideEntries.auditPassedAt),
                    isNull(guideEntries.unpublishedAt),
                    sql`coalesce(${guideEntries.generation} -> 'seo' -> 'reasons', '[]'::jsonb) <> '[]'::jsonb`
                )
            )
            .orderBy(sql`${guideEntries.generatedAt} desc`);
    }

    /**
     * `since` 이후 만들어졌지만 공개되지 않은(읽기 감사를 통과하지 못해 `audit_passed_at`이 비었다) 생성 해설. 주간
     * 운영 메일이 이유를 싣는다. `generation`은 jsonb라 읽는 쪽이 모양을 좁힌다.
     */
    async listHeldBackSince(
        since: Date
    ): Promise<{ slug: string; title: string; generation: unknown }[]> {
        return this.db
            .select({
                slug: guideEntries.slug,
                title: guideEntryContents.title,
                generation: guideEntries.generation,
            })
            .from(guideEntries)
            .innerJoin(
                guideEntryContents,
                and(
                    eq(guideEntryContents.slug, guideEntries.slug),
                    eq(guideEntryContents.locale, DEFAULT_LOCALE)
                )
            )
            .where(
                and(
                    eq(guideEntries.origin, 'generated'),
                    gte(guideEntries.generatedAt, since),
                    isNull(guideEntries.auditPassedAt)
                )
            )
            .orderBy(sql`${guideEntries.generatedAt} desc`);
    }

    /**
     * 이미 저장된 생성 해설의 `related`를 맞춘다(주제 목록의 `related`를 뒤늦게 채울 때). 시드 글은 건드리지 않고, 값이 이미
     * 같은 행은 쓰지 않는다. `updated_at`은 올리지 않는다(관련 카드는 본문 수정이 아니다).
     *
     * @returns 이번 호출로 값이 바뀌었으면 true
     */
    async setRelated(
        slug: string,
        related: readonly string[]
    ): Promise<boolean> {
        const rows = await this.db
            .update(guideEntries)
            .set({ related: [...related] })
            .where(
                and(
                    eq(guideEntries.slug, slug),
                    eq(guideEntries.origin, 'generated'),
                    sql`${guideEntries.related} is distinct from ${sql`ARRAY[${sql.join(
                        related.map(item => sql`${item}`),
                        sql`, `
                    )}]::text[]`}`
                )
            )
            .returning({ slug: guideEntries.slug });
        return rows.length > 0;
    }

    /**
     * 생성 해설을 내린다(`unpublished_at`). 시드 글과 이미 내린 글은 건드리지 않는다. 행은 남겨 같은 주제가 다시
     * 만들어지지 않게 한다.
     *
     * @returns 이번 호출로 내렸으면 true
     */
    async unpublish(slug: string, now: Date): Promise<boolean> {
        const rows = await this.db
            .update(guideEntries)
            .set({ unpublishedAt: now, updatedAt: now })
            .where(
                and(
                    eq(guideEntries.slug, slug),
                    eq(guideEntries.origin, 'generated'),
                    isNull(guideEntries.unpublishedAt)
                )
            )
            .returning({ slug: guideEntries.slug });
        return rows.length > 0;
    }
}
