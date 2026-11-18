CREATE TABLE "aplicacion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pago_id" uuid NOT NULL,
	"venta_id" uuid NOT NULL,
	"cuota_etiqueta" text,
	"concepto" text NOT NULL,
	"valor" bigint NOT NULL,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "aplicacion_concepto_ck" CHECK ("aplicacion"."concepto" in ('mora','interes','capital','abono_extra','gastos_admin'))
);
--> statement-breakpoint
CREATE TABLE "bitacora" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" text NOT NULL,
	"accion" text NOT NULL,
	"entidad" text NOT NULL,
	"entidad_id" text NOT NULL,
	"antes" jsonb,
	"despues" jsonb,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cliente" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nombre" text NOT NULL,
	"genero" text NOT NULL,
	"documento" text NOT NULL,
	"expedida" text NOT NULL,
	"estado_civil" text NOT NULL,
	"direccion" text NOT NULL,
	"telefono" text DEFAULT '' NOT NULL,
	"celular" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"ciudad" text NOT NULL,
	"autorizacion_datos_at" timestamp with time zone,
	"acepta_whatsapp" boolean DEFAULT false NOT NULL,
	"acepta_sms" boolean DEFAULT false NOT NULL,
	"acepta_correo" boolean DEFAULT false NOT NULL,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cliente_documento_uq" UNIQUE("documento"),
	CONSTRAINT "cliente_genero_ck" CHECK ("cliente"."genero" in ('F','M'))
);
--> statement-breakpoint
CREATE TABLE "consecutivo" (
	"tipo" text PRIMARY KEY NOT NULL,
	"prefijo" text NOT NULL,
	"siguiente" integer DEFAULT 1 NOT NULL,
	"ancho" integer DEFAULT 4 NOT NULL,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consecutivo_tipo_ck" CHECK ("consecutivo"."tipo" in ('recibo','promesa','otrosi'))
);
--> statement-breakpoint
CREATE TABLE "cuota" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_version_id" uuid NOT NULL,
	"orden" integer NOT NULL,
	"etiqueta" text NOT NULL,
	"tipo" text NOT NULL,
	"n" integer NOT NULL,
	"fecha" date NOT NULL,
	"interes" bigint NOT NULL,
	"capital" bigint NOT NULL,
	"abono_extra" bigint DEFAULT 0 NOT NULL,
	"valor" bigint NOT NULL,
	"saldo" bigint NOT NULL,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cuota_plan_etiqueta_uq" UNIQUE("plan_version_id","etiqueta")
);
--> statement-breakpoint
CREATE TABLE "documento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo" text NOT NULL,
	"numero" text NOT NULL,
	"venta_id" uuid NOT NULL,
	"pago_id" uuid,
	"r2_key" text,
	"sha256" text,
	"generado_at" timestamp with time zone,
	"anulado" boolean DEFAULT false NOT NULL,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documento_tipo_ck" CHECK ("documento"."tipo" in ('recibo','promesa','tabla','otrosi'))
);
--> statement-breakpoint
CREATE TABLE "empresa" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"razon_social" text NOT NULL,
	"nit" text NOT NULL,
	"representante_legal" text NOT NULL,
	"cedula_representante" text NOT NULL,
	"cedula_representante_expedida" text NOT NULL,
	"direccion" text NOT NULL,
	"ciudad_firma" text NOT NULL,
	"cuenta_recaudo" text NOT NULL,
	"notaria" text NOT NULL,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lote" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proyecto_id" uuid NOT NULL,
	"codigo" text NOT NULL,
	"manzana" text NOT NULL,
	"numero" integer NOT NULL,
	"area" numeric(12, 3) NOT NULL,
	"frente" numeric(12, 3) NOT NULL,
	"fondo" numeric(12, 3) NOT NULL,
	"esquinero" boolean DEFAULT false NOT NULL,
	"precio" bigint NOT NULL,
	"linderos" jsonb NOT NULL,
	"matricula" text NOT NULL,
	"nomenclatura" text NOT NULL,
	"bloqueado" boolean DEFAULT false NOT NULL,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lote_proyecto_codigo_uq" UNIQUE("proyecto_id","codigo")
);
--> statement-breakpoint
CREATE TABLE "pago" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"venta_id" uuid NOT NULL,
	"recibo" text NOT NULL,
	"fecha" date NOT NULL,
	"monto" bigint NOT NULL,
	"medio" text NOT NULL,
	"tipo" text NOT NULL,
	"origen" text DEFAULT 'manual' NOT NULL,
	"estado" text DEFAULT 'vigente' NOT NULL,
	"reversa_de" uuid,
	"plan_version_id" uuid,
	"clave_idempotencia" uuid NOT NULL,
	"aplicado_a" text DEFAULT '' NOT NULL,
	"creado_por" text NOT NULL,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pago_clave_idempotencia_uq" UNIQUE("clave_idempotencia"),
	CONSTRAINT "pago_tipo_ck" CHECK ("pago"."tipo" in ('inicial','cuota','abono_extra','gastos_admin','reverso')),
	CONSTRAINT "pago_origen_ck" CHECK ("pago"."origen" in ('manual','conciliacion','importacion')),
	CONSTRAINT "pago_estado_ck" CHECK ("pago"."estado" in ('vigente','reversado'))
);
--> statement-breakpoint
CREATE TABLE "plan_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"venta_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"motivo" text NOT NULL,
	"otrosi_numero" text,
	"tasa_mensual" numeric(9, 6) NOT NULL,
	"plazo" integer NOT NULL,
	"cuota_fija" bigint NOT NULL,
	"fecha_desembolso" date NOT NULL,
	"monto_base" bigint NOT NULL,
	"descripcion" text DEFAULT '' NOT NULL,
	"vigente" boolean DEFAULT true NOT NULL,
	"creado_por" text NOT NULL,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_version_venta_version_uq" UNIQUE("venta_id","version"),
	CONSTRAINT "plan_version_motivo_ck" CHECK ("plan_version"."motivo" in ('venta','abono_extra','refinanciacion','reverso'))
);
--> statement-breakpoint
CREATE TABLE "proyecto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nombre" text NOT NULL,
	"nombre_docs" text NOT NULL,
	"ubicacion" text NOT NULL,
	"municipio" text NOT NULL,
	"licencia" text NOT NULL,
	"matricula_global" text NOT NULL,
	"cedula_catastral_global" text NOT NULL,
	"condiciones" jsonb NOT NULL,
	"urbanismo" jsonb NOT NULL,
	"plano_svg" text,
	"activo" boolean DEFAULT true NOT NULL,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "separacion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lote_id" uuid NOT NULL,
	"cliente_id" uuid NOT NULL,
	"asesor_id" text NOT NULL,
	"fecha" date NOT NULL,
	"valor" bigint NOT NULL,
	"vence" date NOT NULL,
	"estado" text DEFAULT 'activa' NOT NULL,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "separacion_estado_ck" CHECK ("separacion"."estado" in ('activa','liberada','convertida'))
);
--> statement-breakpoint
CREATE TABLE "venta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proyecto_id" uuid NOT NULL,
	"codigo" text NOT NULL,
	"cliente_id" uuid NOT NULL,
	"asesor_id" text NOT NULL,
	"fecha" date NOT NULL,
	"precio" bigint NOT NULL,
	"descuento" bigint DEFAULT 0 NOT NULL,
	"modelo" text NOT NULL,
	"gastos_admin" bigint DEFAULT 0 NOT NULL,
	"estado" text DEFAULT 'activa' NOT NULL,
	"clave_idempotencia" uuid,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "venta_codigo_uq" UNIQUE("codigo"),
	CONSTRAINT "venta_clave_idempotencia_uq" UNIQUE("clave_idempotencia"),
	CONSTRAINT "venta_estado_ck" CHECK ("venta"."estado" in ('activa','pagada','anulada')),
	CONSTRAINT "venta_modelo_ck" CHECK ("venta"."modelo" in ('contado','sin_interes','credito'))
);
--> statement-breakpoint
CREATE TABLE "venta_lote" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"venta_id" uuid NOT NULL,
	"lote_id" uuid NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "aplicacion" ADD CONSTRAINT "aplicacion_pago_id_pago_id_fk" FOREIGN KEY ("pago_id") REFERENCES "public"."pago"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aplicacion" ADD CONSTRAINT "aplicacion_venta_id_venta_id_fk" FOREIGN KEY ("venta_id") REFERENCES "public"."venta"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuota" ADD CONSTRAINT "cuota_plan_version_id_plan_version_id_fk" FOREIGN KEY ("plan_version_id") REFERENCES "public"."plan_version"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento" ADD CONSTRAINT "documento_venta_id_venta_id_fk" FOREIGN KEY ("venta_id") REFERENCES "public"."venta"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento" ADD CONSTRAINT "documento_pago_id_pago_id_fk" FOREIGN KEY ("pago_id") REFERENCES "public"."pago"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lote" ADD CONSTRAINT "lote_proyecto_id_proyecto_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyecto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pago" ADD CONSTRAINT "pago_venta_id_venta_id_fk" FOREIGN KEY ("venta_id") REFERENCES "public"."venta"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pago" ADD CONSTRAINT "pago_plan_version_id_plan_version_id_fk" FOREIGN KEY ("plan_version_id") REFERENCES "public"."plan_version"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_version" ADD CONSTRAINT "plan_version_venta_id_venta_id_fk" FOREIGN KEY ("venta_id") REFERENCES "public"."venta"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "separacion" ADD CONSTRAINT "separacion_lote_id_lote_id_fk" FOREIGN KEY ("lote_id") REFERENCES "public"."lote"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "separacion" ADD CONSTRAINT "separacion_cliente_id_cliente_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."cliente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venta" ADD CONSTRAINT "venta_proyecto_id_proyecto_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyecto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venta" ADD CONSTRAINT "venta_cliente_id_cliente_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."cliente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venta_lote" ADD CONSTRAINT "venta_lote_venta_id_venta_id_fk" FOREIGN KEY ("venta_id") REFERENCES "public"."venta"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venta_lote" ADD CONSTRAINT "venta_lote_lote_id_lote_id_fk" FOREIGN KEY ("lote_id") REFERENCES "public"."lote"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "plan_version_vigente_uq" ON "plan_version" USING btree ("venta_id") WHERE "plan_version"."vigente";--> statement-breakpoint
CREATE UNIQUE INDEX "separacion_lote_activa_uq" ON "separacion" USING btree ("lote_id") WHERE "separacion"."estado" = 'activa';--> statement-breakpoint
CREATE UNIQUE INDEX "venta_lote_lote_activa_uq" ON "venta_lote" USING btree ("lote_id") WHERE "venta_lote"."activa";