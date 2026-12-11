CREATE TABLE "mail_unsubscribe_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"topic" text NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mail_unsubscribe_events_kind_check" CHECK ("mail_unsubscribe_events"."kind" IN ('topic','all'))
);
--> statement-breakpoint
CREATE INDEX "mail_unsubscribe_events_topic_created_at_idx" ON "mail_unsubscribe_events" USING btree ("topic","created_at");