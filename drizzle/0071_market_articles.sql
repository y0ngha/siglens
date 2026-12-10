CREATE TABLE "market_articles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"market" text NOT NULL,
	"slug" text NOT NULL,
	"session_date" date NOT NULL,
	"locale" "content_locale" DEFAULT 'ko' NOT NULL,
	"title" text NOT NULL,
	"summary" text,
	"narrative" jsonb,
	"data" jsonb NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text NOT NULL,
	"verification" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"model" text,
	"prompt_version" text,
	"indexable" boolean DEFAULT false NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "market_articles_kind_check" CHECK ("market_articles"."kind" IN ('close','preopen','issue')),
	CONSTRAINT "market_articles_market_check" CHECK ("market_articles"."market" IN ('us','kr')),
	CONSTRAINT "market_articles_status_check" CHECK ("market_articles"."status" IN ('published','data_only','failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "market_articles_kind_market_slug_locale_uidx" ON "market_articles" USING btree ("kind","market","slug","locale");--> statement-breakpoint
CREATE INDEX "market_articles_recent_idx" ON "market_articles" USING btree ("market","kind","locale","session_date" DESC NULLS LAST);