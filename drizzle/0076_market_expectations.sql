CREATE TABLE "expectation_outcomes" (
	"subject" text PRIMARY KEY NOT NULL,
	"resolved_at" timestamp with time zone NOT NULL,
	"actual" double precision NOT NULL,
	"unit" text NOT NULL,
	"hit_bucket" boolean,
	"expected" jsonb,
	"index_reaction" jsonb,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "expectation_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"as_of_date" date NOT NULL,
	"family" text NOT NULL,
	"subject" text NOT NULL,
	"market" text NOT NULL,
	"source" text NOT NULL,
	"source_kind" text NOT NULL,
	"outcomes" jsonb,
	"scalar" jsonb,
	"liquidity" jsonb NOT NULL,
	"quality" text NOT NULL,
	"question" text,
	"resolves_at" timestamp with time zone,
	"source_ref" text NOT NULL,
	"captured_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "expectation_snapshots_date_source_subject_uidx" ON "expectation_snapshots" USING btree ("as_of_date","source","subject");--> statement-breakpoint
CREATE INDEX "expectation_snapshots_subject_date_idx" ON "expectation_snapshots" USING btree ("subject","as_of_date" DESC NULLS LAST);