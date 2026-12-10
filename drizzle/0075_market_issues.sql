CREATE TABLE "market_issue_articles" (
	"issue_id" uuid NOT NULL,
	"news_id" text NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "market_issue_articles_issue_id_news_id_pk" PRIMARY KEY("issue_id","news_id")
);
--> statement-breakpoint
CREATE TABLE "market_issue_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issue_id" uuid NOT NULL,
	"stage" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"reaction" jsonb,
	CONSTRAINT "market_issue_events_stage_check" CHECK ("market_issue_events"."stage" IN ('start','escalate','ease','end'))
);
--> statement-breakpoint
CREATE TABLE "market_issues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"market" text NOT NULL,
	"topic" text NOT NULL,
	"event_key" text,
	"title_ko" text NOT NULL,
	"summary_ko" text,
	"stage" text NOT NULL,
	"status" text NOT NULL,
	"scheduled" boolean DEFAULT false NOT NULL,
	"first_seen" timestamp with time zone NOT NULL,
	"last_seen" timestamp with time zone NOT NULL,
	"article_count" integer DEFAULT 0 NOT NULL,
	"outlet_count" integer DEFAULT 0 NOT NULL,
	"reaction" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"verification" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"indexable" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "market_issues_slug_unique" UNIQUE("slug"),
	CONSTRAINT "market_issues_topic_check" CHECK ("market_issues"."topic" IN ('monetary_policy','macro_surprise','fiscal','trade_sanctions','war_conflict','financial_system','market_structure','megacap','other')),
	CONSTRAINT "market_issues_stage_check" CHECK ("market_issues"."stage" IN ('start','escalate','ease','end')),
	CONSTRAINT "market_issues_status_check" CHECK ("market_issues"."status" IN ('candidate','published','retired'))
);
--> statement-breakpoint
ALTER TABLE "market_news" ADD COLUMN "scope" text;--> statement-breakpoint
ALTER TABLE "market_news" ADD COLUMN "topic" text;--> statement-breakpoint
ALTER TABLE "market_news" ADD COLUMN "event_key" text;--> statement-breakpoint
ALTER TABLE "market_issue_articles" ADD CONSTRAINT "market_issue_articles_issue_id_market_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."market_issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "market_issue_articles" ADD CONSTRAINT "market_issue_articles_news_id_market_news_id_fk" FOREIGN KEY ("news_id") REFERENCES "public"."market_news"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "market_issue_events" ADD CONSTRAINT "market_issue_events_issue_id_market_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."market_issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "market_issue_articles_news_idx" ON "market_issue_articles" USING btree ("news_id");--> statement-breakpoint
CREATE UNIQUE INDEX "market_issue_events_issue_stage_at_uidx" ON "market_issue_events" USING btree ("issue_id","stage","at");--> statement-breakpoint
CREATE INDEX "market_issues_status_last_seen_idx" ON "market_issues" USING btree ("status","last_seen" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "market_issues_topic_idx" ON "market_issues" USING btree ("topic");--> statement-breakpoint
CREATE INDEX "market_news_event_key_published_at_idx" ON "market_news" USING btree ("event_key","published_at" DESC NULLS LAST) WHERE "market_news"."event_key" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "market_news" ADD CONSTRAINT "market_news_scope_check" CHECK ("market_news"."scope" IN ('market','sector','single'));--> statement-breakpoint
ALTER TABLE "market_news" ADD CONSTRAINT "market_news_topic_check" CHECK ("market_news"."topic" IN ('monetary_policy','macro_surprise','fiscal','trade_sanctions','war_conflict','financial_system','market_structure','megacap','other'));