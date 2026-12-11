CREATE TABLE "guide_topic_demand" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"topic_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "guide_topic_demand_created_at_idx" ON "guide_topic_demand" USING btree ("created_at");