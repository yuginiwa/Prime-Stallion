import 'server-only';
import { createHash, createHmac } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { DocStorageProvider } from '@/domain/cashflow-documents';

export type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
};

export function getR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() ?? '';
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() ?? '';
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() ?? '';
  const bucketName = process.env.R2_BUCKET_NAME?.trim() ?? '';
  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) return null;
  return { accountId, accessKeyId, secretAccessKey, bucketName };
}

/** Uses private Cloudflare R2 automatically when configured, falling back cleanly to Supabase Storage. */
export function getActiveStorageProvider(): DocStorageProvider {
  const override = process.env.CASHFLOW_STORAGE_PROVIDER?.trim().toLowerCase();
  if (override === 'supabase') return 'supabase';
  return getR2Config() ? 'r2' : 'supabase';
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

// ============================================================================
// ZERO-DEPENDENCY AWS SIGV4 SIGNER FOR CLOUDFLARE R2 S3 API
// ============================================================================

function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

function rfc3986Encode(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function encodeObjectPath(key: string): string {
  return key
    .replace(/^\/+/, '')
    .split('/')
    .map((seg) => rfc3986Encode(seg))
    .join('/');
}

function getAmzTimestamps(now = new Date()): { amzDate: string; dateStamp: string } {
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}

function buildSigningKey(secretAccessKey: string, dateStamp: string): Buffer {
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, 'auto');
  const kService = hmac(kRegion, 's3');
  return hmac(kService, 'aws4_request');
}

function buildR2SignedHeaders(params: {
  config: R2Config;
  method: 'PUT' | 'GET' | 'DELETE';
  storageKey: string;
  payloadHash: string;
  contentType?: string;
}): { url: string; headers: Record<string, string> } {
  const { config, method, storageKey, payloadHash, contentType } = params;
  const { amzDate, dateStamp } = getAmzTimestamps();
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${rfc3986Encode(config.bucketName)}/${encodeObjectPath(storageKey)}`;
  const url = `https://${host}${canonicalUri}`;

  const headersToSign: Record<string, string> = {
    host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (contentType) {
    headersToSign['content-type'] = contentType;
  }

  const sortedKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headersToSign[k]}\n`).join('');
  const signedHeaders = sortedKeys.join(';');

  const canonicalRequest = [
    method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    createHash('sha256').update(canonicalRequest, 'utf8').digest('hex'),
  ].join('\n');

  const signature = hmac(buildSigningKey(config.secretAccessKey, dateStamp), stringToSign).toString('hex');

  const outHeaders: Record<string, string> = {
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  if (contentType) outHeaders['content-type'] = contentType;

  return { url, headers: outHeaders };
}

/** Locally signs a 60-second private Cloudflare R2 presigned GET URL with exact Content-Disposition filename! */
export function buildR2PresignedGetUrl(params: {
  config: R2Config;
  storageKey: string;
  downloadFilename: string;
  mode: 'preview' | 'download';
  expiresSeconds?: number;
}): string {
  const { config, storageKey, downloadFilename, mode } = params;
  const expires = Math.max(10, Math.min(300, params.expiresSeconds ?? 60));
  const { amzDate, dateStamp } = getAmzTimestamps();
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${rfc3986Encode(config.bucketName)}/${encodeObjectPath(storageKey)}`;
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;

  const safeName = downloadFilename.replace(/["\\\r\n]/g, '_');
  const disposition =
    mode === 'download'
      ? `attachment; filename="${safeName}"`
      : `inline; filename="${safeName}"`;

  const queryParams: Array<[string, string]> = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${config.accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expires)],
    ['X-Amz-SignedHeaders', 'host'],
    ['response-content-disposition', disposition],
  ];

  // AWS SigV4 requires strict ASCII / code-point ordering (NOT localeCompare!)
  queryParams.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const canonicalQuery = queryParams
    .map(([k, v]) => `${rfc3986Encode(k)}=${rfc3986Encode(v)}`)
    .join('&');

  const canonicalRequest = [
    'GET',
    canonicalUri,
    canonicalQuery,
    `host:${host}\n`,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    createHash('sha256').update(canonicalRequest, 'utf8').digest('hex'),
  ].join('\n');

  const signature = hmac(buildSigningKey(config.secretAccessKey, dateStamp), stringToSign).toString('hex');
  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

// ============================================================================
// UNIFIED PRIVATE STORAGE ADAPTER (Cloudflare R2 + Supabase Legacy Fallback)
// ============================================================================

export async function uploadPrivateDocumentBytes(params: {
  storageKey: string;
  bytes: Uint8Array;
  contentType: string;
  supabase: SupabaseClient;
}): Promise<{ ok: boolean; provider: DocStorageProvider; error?: string }> {
  const provider = getActiveStorageProvider();

  if (provider === 'r2') {
    const config = getR2Config();
    if (!config) {
      return { ok: false, provider: 'r2', error: 'Cloudflare R2 credentials are incomplete.' };
    }
    const payloadHash = sha256Hex(params.bytes);
    const { url, headers } = buildR2SignedHeaders({
      config,
      method: 'PUT',
      storageKey: params.storageKey,
      payloadHash,
      contentType: params.contentType,
    });
    const res = await fetch(url, {
      method: 'PUT',
      headers,
      body: Buffer.from(params.bytes),
    });
    if (!res.ok) {
      return {
        ok: false,
        provider: 'r2',
        error: `Cloudflare R2 upload failed (${res.status}).`,
      };
    }
    return { ok: true, provider: 'r2' };
  }

  const { error } = await params.supabase.storage
    .from('cashflow-receipts')
    .upload(params.storageKey, params.bytes, {
      contentType: params.contentType,
      upsert: false,
    });

  if (error) {
    return { ok: false, provider: 'supabase', error: error.message };
  }
  return { ok: true, provider: 'supabase' };
}

export async function createPrivateDocumentSignedUrl(params: {
  provider: DocStorageProvider;
  storageKey: string;
  downloadFilename: string;
  mode: 'preview' | 'download';
  expiresSeconds?: number;
  supabase: SupabaseClient;
}): Promise<{ ok: boolean; url?: string; error?: string }> {
  if (params.provider === 'r2') {
    const config = getR2Config();
    if (!config) {
      return { ok: false, error: 'Cloudflare R2 credentials are not configured on this server.' };
    }
    const url = buildR2PresignedGetUrl({
      config,
      storageKey: params.storageKey,
      downloadFilename: params.downloadFilename,
      mode: params.mode,
      expiresSeconds: params.expiresSeconds ?? 60,
    });
    return { ok: true, url };
  }

  const { data, error } = await params.supabase.storage
    .from('cashflow-receipts')
    .createSignedUrl(
      params.storageKey,
      params.expiresSeconds ?? 60,
      params.mode === 'download' ? { download: params.downloadFilename } : undefined,
    );

  if (error || !data?.signedUrl) {
    return { ok: false, error: error?.message ?? 'Could not issue private download link.' };
  }
  return { ok: true, url: data.signedUrl };
}

export async function fetchPrivateDocumentBytes(params: {
  provider: DocStorageProvider;
  storageKey: string;
  supabase: SupabaseClient;
}): Promise<Uint8Array | null> {
  if (params.provider === 'r2') {
    const config = getR2Config();
    if (!config) return null;
    const { url, headers } = buildR2SignedHeaders({
      config,
      method: 'GET',
      storageKey: params.storageKey,
      payloadHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    });
    const res = await fetch(url, { method: 'GET', headers });
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  }

  const { data, error } = await params.supabase.storage
    .from('cashflow-receipts')
    .download(params.storageKey);
  if (error || !data) return null;
  return new Uint8Array(await data.arrayBuffer());
}
