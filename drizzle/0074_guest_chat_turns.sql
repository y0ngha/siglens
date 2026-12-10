CREATE TABLE "guest_chat_turns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_key" varchar(64) NOT NULL,
	"seq" integer NOT NULL,
	"role" varchar(16) NOT NULL,
	"content" text NOT NULL,
	"tool_calls" jsonb,
	"tool_result_summary" jsonb,
	"model" varchar(64),
	"usage" jsonb,
	"status" varchar(16) NOT NULL,
	"locale" "content_locale" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guest_chat_turns_role_check" CHECK ("guest_chat_turns"."role" IN ('user','assistant','tool')),
	CONSTRAINT "guest_chat_turns_status_check" CHECK ("guest_chat_turns"."status" IN ('complete','aborted','error'))
);
--> statement-breakpoint
CREATE INDEX "guest_chat_turns_created_at_idx" ON "guest_chat_turns" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "guest_chat_turns_conversation_seq_idx" ON "guest_chat_turns" USING btree ("conversation_key","seq");