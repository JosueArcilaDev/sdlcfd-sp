ALTER TABLE "venta" ADD COLUMN "promesa_firmada_el" date;--> statement-breakpoint
UPDATE "venta" SET "promesa_firmada_el" = "fecha";
