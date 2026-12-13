ALTER TABLE "mail_alert_deliveries" ADD COLUMN "edition" text DEFAULT 'morning' NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_alert_deliveries" ADD CONSTRAINT "mail_alert_deliveries_edition_check" CHECK ("mail_alert_deliveries"."edition" IN ('morning','kr_close'));--> statement-breakpoint
CREATE UNIQUE INDEX "mail_alert_deliveries_subscriber_date_edition_uidx" ON "mail_alert_deliveries" USING btree ("subscriber_id","alert_date","edition");--> statement-breakpoint
DROP INDEX "mail_alert_deliveries_subscriber_date_uidx";
