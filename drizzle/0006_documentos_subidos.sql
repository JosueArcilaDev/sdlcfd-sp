ALTER TABLE "documento" DROP CONSTRAINT "documento_tipo_ck";--> statement-breakpoint
ALTER TABLE "documento" ADD COLUMN "origen" text DEFAULT 'generado' NOT NULL;--> statement-breakpoint
ALTER TABLE "documento" ADD COLUMN "nombre_archivo" text;--> statement-breakpoint
ALTER TABLE "documento" ADD COLUMN "mime" text;--> statement-breakpoint
ALTER TABLE "documento" ADD COLUMN "tamano" integer;--> statement-breakpoint
ALTER TABLE "documento" ADD COLUMN "subido_por" text;--> statement-breakpoint
ALTER TABLE "documento" ADD CONSTRAINT "documento_origen_ck" CHECK ("documento"."origen" in ('generado','subido'));--> statement-breakpoint
ALTER TABLE "documento" ADD CONSTRAINT "documento_tipo_ck" CHECK ("documento"."tipo" in ('recibo','promesa','tabla','otrosi','soporte_pago','promesa_firmada'));