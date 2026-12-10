CREATE TABLE "macro_snapshots" (
	"slot_at" timestamp with time zone NOT NULL,
	"instrument" text NOT NULL,
	"price" numeric(20, 6) NOT NULL,
	"change_pct" numeric(10, 4),
	"quote_at" timestamp with time zone,
	"source" text NOT NULL,
	CONSTRAINT "macro_snapshots_slot_at_instrument_pk" PRIMARY KEY("slot_at","instrument")
);
--> statement-breakpoint
CREATE INDEX "macro_snapshots_instrument_slot_idx" ON "macro_snapshots" USING btree ("instrument","slot_at" DESC NULLS LAST);