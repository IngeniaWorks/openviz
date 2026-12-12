ALTER TABLE "extraction_records" ADD COLUMN "user_id" uuid;--> statement-breakpoint
ALTER TABLE "project_assets" ADD COLUMN "user_id" uuid;--> statement-breakpoint
ALTER TABLE "task_records" ADD COLUMN "user_id" uuid;--> statement-breakpoint
ALTER TABLE "extraction_records" ADD CONSTRAINT "extraction_records_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_assets" ADD CONSTRAINT "project_assets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_records" ADD CONSTRAINT "task_records_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;