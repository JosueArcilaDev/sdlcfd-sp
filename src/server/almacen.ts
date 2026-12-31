import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export interface Almacen {
  put(key: string, data: Uint8Array, tipo: string): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  /** URL firmada para que el navegador suba directo (PUT); null si el almacén no la ofrece (disco). */
  urlSubida(key: string, tipo: string, segundos: number): Promise<string | null>;
  /** Tamaño en bytes del objeto, o null si no existe. */
  tamano(key: string): Promise<number | null>;
}

/** Almacén en disco (desarrollo): cada clave es un archivo bajo `raiz`. */
export function almacenDisco(raiz: string): Almacen {
  const base = path.resolve(raiz);
  const ruta = (key: string) => {
    const r = path.resolve(base, key);
    if (!r.startsWith(base + path.sep)) throw new Error("Clave de almacén inválida");
    return r;
  };
  return {
    async put(key, data) {
      const r = ruta(key);
      await mkdir(path.dirname(r), { recursive: true });
      await writeFile(r, data);
    },
    async get(key) {
      try {
        return new Uint8Array(await readFile(ruta(key)));
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw e;
      }
    },
    async urlSubida() {
      return null;
    },
    async tamano(key) {
      try {
        return (await stat(ruta(key))).size;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw e;
      }
    },
  };
}

/** Cloudflare R2 (compatible con S3). */
export function almacenR2(cfg: { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string }): Almacen {
  const s3 = new S3Client({
    region: "auto",
    endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
  });
  return {
    async put(key, data, tipo) {
      await s3.send(new PutObjectCommand({ Bucket: cfg.bucket, Key: key, Body: data, ContentType: tipo }));
    },
    async get(key) {
      try {
        const r = await s3.send(new GetObjectCommand({ Bucket: cfg.bucket, Key: key }));
        return r.Body ? await r.Body.transformToByteArray() : null;
      } catch (e) {
        if ((e as { name?: string }).name === "NoSuchKey") return null;
        throw e;
      }
    },
    async urlSubida(key, tipo, segundos) {
      return getSignedUrl(s3, new PutObjectCommand({ Bucket: cfg.bucket, Key: key, ContentType: tipo }), { expiresIn: segundos });
    },
    async tamano(key) {
      try {
        const r = await s3.send(new HeadObjectCommand({ Bucket: cfg.bucket, Key: key }));
        return r.ContentLength ?? null;
      } catch (e) {
        const n = (e as { name?: string }).name;
        if (n === "NotFound" || n === "NoSuchKey") return null;
        throw e;
      }
    },
  };
}

/** true si R2 está configurado; si no, se usa el disco (solo desarrollo). */
export const hayR2 = () => { const e = process.env; return !!(e.R2_BUCKET && e.R2_ACCOUNT_ID && e.R2_ACCESS_KEY_ID && e.R2_SECRET_ACCESS_KEY); };

let instancia: Almacen | undefined;

/** R2 si hay `R2_BUCKET`; si no, disco `.almacen/`. */
export function almacen(): Almacen {
  if (!instancia) {
    const e = process.env;
    instancia = e.R2_BUCKET && e.R2_ACCOUNT_ID && e.R2_ACCESS_KEY_ID && e.R2_SECRET_ACCESS_KEY
      ? almacenR2({ accountId: e.R2_ACCOUNT_ID, accessKeyId: e.R2_ACCESS_KEY_ID, secretAccessKey: e.R2_SECRET_ACCESS_KEY, bucket: e.R2_BUCKET })
      : almacenDisco(path.join(process.cwd(), ".almacen"));
  }
  return instancia;
}
