CREATE TABLE "explainer_attempts" (
	"topic_key" text PRIMARY KEY NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_outcome" text NOT NULL,
	"last_reasons" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "guide_entries" ADD COLUMN "origin" text DEFAULT 'seed' NOT NULL;--> statement-breakpoint
ALTER TABLE "guide_entries" ADD COLUMN "generated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "guide_entries" ADD COLUMN "audit_passed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "guide_entries" ADD COLUMN "unpublished_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "guide_entries" ADD COLUMN "generation" jsonb;--> statement-breakpoint
ALTER TABLE "guide_entries" ADD CONSTRAINT "guide_entries_origin_check" CHECK ("guide_entries"."origin" IN ('seed','generated'));