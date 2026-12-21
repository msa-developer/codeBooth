CREATE TABLE "room_members" (
	"id" uuid PRIMARY KEY NOT NULL,
	"room_id" uuid NOT NULL,
	"token" uuid DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"hand" boolean DEFAULT false NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"connection_id" uuid,
	"connected_until" timestamp with time zone,
	"chat" boolean DEFAULT false NOT NULL,
	"video" boolean DEFAULT false NOT NULL,
	CONSTRAINT "room_members_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"public_id" text NOT NULL,
	"name" text NOT NULL,
	"owner" uuid NOT NULL,
	"epoch" integer DEFAULT 0 NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"code" text DEFAULT '' NOT NULL,
	"language" text DEFAULT 'javascript' NOT NULL,
	"output" text DEFAULT '' NOT NULL,
	"run_id" uuid,
	"run_until" timestamp with time zone,
	"typing_until" timestamp with time zone,
	"presenter" uuid,
	CONSTRAINT "rooms_public_id_unique" UNIQUE("public_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sync_cleanup" (
	"id" uuid PRIMARY KEY NOT NULL,
	"users" text[] DEFAULT '{}',
	"expires" timestamp with time zone NOT NULL,
	"closing" boolean DEFAULT false,
	"tasks" jsonb DEFAULT '{}'::jsonb
);
--> statement-breakpoint
ALTER TABLE "room_members" ADD CONSTRAINT "room_members_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_members_room_idx" ON "room_members" USING btree ("room_id");--> statement-breakpoint
CREATE INDEX "room_members_expiry_idx" ON "room_members" USING btree ("expires_at");