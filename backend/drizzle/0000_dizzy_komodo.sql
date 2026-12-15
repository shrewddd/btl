CREATE TABLE "admins" (
	"telegram_id" bigint PRIMARY KEY NOT NULL,
	CONSTRAINT "admin_user_id" CHECK ("admins"."telegram_id" > 0)
);
--> statement-breakpoint
CREATE TABLE "sponsors" (
	"telegram_id" bigint PRIMARY KEY NOT NULL,
	"handle" text NOT NULL,
	"spins" integer NOT NULL,
	CONSTRAINT "sponsors_handle_unique" UNIQUE("handle"),
	CONSTRAINT "sponsor_chat_id" CHECK ("sponsors"."telegram_id" < 0),
	CONSTRAINT "sponsor_handle" CHECK ("sponsors"."handle" ~ '^[a-z0-9_]{1,32}$'),
	CONSTRAINT "positive_spins" CHECK ("sponsors"."spins" > 0)
);
