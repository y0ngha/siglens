CREATE TABLE "email_report_symbol_prefs" (
	"user_id" uuid NOT NULL,
	"symbol" varchar(32) NOT NULL,
	"mode" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_report_symbol_prefs_user_id_symbol_pk" PRIMARY KEY("user_id","symbol"),
	CONSTRAINT "email_report_symbol_prefs_mode_check" CHECK ("email_report_symbol_prefs"."mode" IN ('detail','summary'))
);
--> statement-breakpoint
ALTER TABLE "email_report_symbol_prefs" ADD CONSTRAINT "email_report_symbol_prefs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;