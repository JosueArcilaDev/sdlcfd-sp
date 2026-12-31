CREATE TABLE "pago_medio" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pago_id" uuid NOT NULL,
	"medio" text NOT NULL,
	"monto" bigint NOT NULL,
	"referencia" text,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pago_medio_medio_ck" CHECK ("pago_medio"."medio" in ('efectivo','transferencia','consignacion')),
	CONSTRAINT "pago_medio_monto_ck" CHECK ("pago_medio"."monto" > 0)
);
--> statement-breakpoint
ALTER TABLE "pago_medio" ADD CONSTRAINT "pago_medio_pago_id_pago_id_fk" FOREIGN KEY ("pago_id") REFERENCES "public"."pago"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pago_medio_pago_idx" ON "pago_medio" USING btree ("pago_id");--> statement-breakpoint
ALTER TABLE "pago" ADD CONSTRAINT "pago_medio_ck" CHECK ("pago"."medio" in ('efectivo','transferencia','consignacion','mixto'));--> statement-breakpoint
-- Pagos anteriores: una fila con su medio y su monto.
INSERT INTO "pago_medio" ("pago_id", "medio", "monto", "creado_at") SELECT "id", "medio", "monto", "creado_at" FROM "pago" WHERE "monto" > 0;
