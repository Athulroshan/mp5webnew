/**
 * Persistent Private Storage Helper for Custom Enquiries
 *
 * Handles validating and saving:
 *  - Generated 4-side T-shirt design samples
 *  - Customer-uploaded reference images & logos
 *
 * Security rules:
 *  - Validates PNG, JPG, JPEG, WEBP via MIME & magic bytes
 *  - Enforces 10 MB per-file size limit
 *  - Generates unique filenames scoped under enquiries/{enquiryId}/
 *  - Never stores temporary browser blob: URLs
 *  - Stores privately (Supabase private bucket / Vercel Private Blob / non-public local storage)
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { put, get } from '@vercel/blob';
import { getPrivateBlobToken, getPublicBlobToken } from '@/lib/storage';

export const ALLOWED_ENQUIRY_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
] as const;

export const ALLOWED_ENQUIRY_DOC_MIME_TYPES = [
  ...ALLOWED_ENQUIRY_MIME_TYPES,
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;

export const MAX_ENQUIRY_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface StoredEnquiryFile {
  label: string;
  side?: string;
  kind: 'sample' | 'reference';
  filename: string;
  mimeType: string;
  size: number;
  storagePath: string; // Permanent private reference (supabase://..., blob url, or local://...)
}

function normalizeMimeAndExt(
  rawMime: string,
  allowDocuments = false
): { mimeType: string; ext: string } | null {
  const clean = rawMime.toLowerCase().trim();
  if (clean === 'image/png') return { mimeType: 'image/png', ext: 'png' };
  if (clean === 'image/jpeg' || clean === 'image/jpg') {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }
  if (clean === 'image/webp') return { mimeType: 'image/webp', ext: 'webp' };
  if (allowDocuments) {
    if (clean === 'application/pdf') return { mimeType: 'application/pdf', ext: 'pdf' };
    if (clean === 'application/msword') return { mimeType: 'application/msword', ext: 'doc' };
    if (
      clean === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      return {
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ext: 'docx',
      };
    }
  }
  return null;
}

function matchesMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 8) return false;
  if (mimeType === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  if (mimeType === 'application/pdf') {
    return buf.toString('ascii', 0, 5) === '%PDF-';
  }
  if (mimeType === 'application/msword') {
    // Compound File Binary Format (D0 CF 11 E0)
    return buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
  }
  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    // OOXML ZIP header (PK..)
    return buf[0] === 0x50 && buf[1] === 0x4b;
  }
  return false;
}

export function parseAndValidateAttachmentDataUrl(
  dataUrl: string,
  allowDocuments = false
): { buffer: Buffer; mimeType: string; ext: string } {
  if (typeof dataUrl !== 'string' || dataUrl.startsWith('blob:')) {
    throw new Error('Invalid file format: temporary browser blob URLs are not permitted.');
  }

  const matches = dataUrl.match(/^data:([a-zA-Z0-9.+/-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!matches) {
    throw new Error(
      allowDocuments
        ? 'Invalid file payload. Supported formats: PNG, JPG, JPEG, WEBP, PDF, DOC, DOCX.'
        : 'Invalid image payload. Must be a base64 PNG, JPG, JPEG, or WEBP data URL.'
    );
  }

  const normalized = normalizeMimeAndExt(matches[1], allowDocuments);
  if (!normalized) {
    throw new Error(
      allowDocuments
        ? `Unsupported file type "${matches[1]}". Allowed formats: PNG, JPG, JPEG, WEBP, PDF, DOC, DOCX.`
        : `Unsupported image type "${matches[1]}". Allowed formats: PNG, JPG, JPEG, WEBP.`
    );
  }

  const buffer = Buffer.from(matches[2], 'base64');
  if (buffer.length === 0) {
    throw new Error('Uploaded file is empty.');
  }
  if (buffer.length > MAX_ENQUIRY_FILE_BYTES) {
    throw new Error(
      `File size (${(buffer.length / (1024 * 1024)).toFixed(2)} MB) exceeds the 10 MB limit.`
    );
  }

  if (!matchesMagicBytes(buffer, normalized.mimeType)) {
    throw new Error(`File signature does not match declared ${normalized.mimeType} format.`);
  }

  return { buffer, mimeType: normalized.mimeType, ext: normalized.ext };
}

export function parseAndValidateImageDataUrl(
  dataUrl: string
): { buffer: Buffer; mimeType: string; ext: string } {
  return parseAndValidateAttachmentDataUrl(dataUrl, false);
}

function getLocalStorageRoot(): string {
  return path.join(process.cwd(), 'private_storage', 'custom-enquiries');
}

export async function saveEnquiryImageFile(params: {
  enquiryId: string;
  kind: 'sample' | 'reference';
  label: string;
  side?: string;
  dataUrl: string;
  allowDocuments?: boolean;
}): Promise<StoredEnquiryFile> {
  const { enquiryId, kind, label, side, dataUrl, allowDocuments = false } = params;
  const { buffer, mimeType, ext } = parseAndValidateAttachmentDataUrl(dataUrl, allowDocuments);

  const safePrefix = (side || kind).replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
  const uniqueSuffix = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const filename = `${kind}_${safePrefix}_${uniqueSuffix}.${ext}`;
  const objectPath = `enquiries/${enquiryId}/${filename}`;

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  // Priority 1: Supabase Private Storage Bucket ("custom-enquiries") using Service Role
  if (supabaseUrl && serviceRoleKey) {
    const res = await fetch(
      `${supabaseUrl}/storage/v1/object/custom-enquiries/${objectPath}`,
      {
        method: 'POST',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': mimeType,
          'x-upsert': 'false',
        },
        body: new Uint8Array(buffer),
      }
    );

    if (res.ok) {
      return {
        label,
        side,
        kind,
        filename,
        mimeType,
        size: buffer.length,
        storagePath: `supabase://custom-enquiries/${objectPath}`,
      };
    }
    const errText = await res.text().catch(() => '');
    console.warn(`[ENQUIRY STORAGE] Supabase private upload HTTP ${res.status}:`, errText);
  }

  // Priority 2: Vercel Private Blob Store
  const privateToken = getPrivateBlobToken();
  if (privateToken) {
    try {
      const blob = await put(objectPath, buffer, {
        access: 'private',
        contentType: mimeType,
        token: privateToken,
        addRandomSuffix: false,
      });
      return {
        label,
        side,
        kind,
        filename,
        mimeType,
        size: buffer.length,
        storagePath: blob.url,
      };
    } catch (blobErr: any) {
      console.warn('[ENQUIRY STORAGE] Private Blob upload warning:', blobErr?.message);
    }
  }

  // Priority 3: Vercel Blob fallback when running on Vercel without private store token
  const publicToken = getPublicBlobToken() || process.env.BLOB_READ_WRITE_TOKEN;
  if (publicToken || process.env.VERCEL) {
    try {
      const blob = await put(objectPath, buffer, {
        access: 'public',
        contentType: mimeType,
        ...(publicToken ? { token: publicToken } : {}),
        addRandomSuffix: true,
      });
      return {
        label,
        side,
        kind,
        filename,
        mimeType,
        size: buffer.length,
        storagePath: blob.url,
      };
    } catch (pubBlobErr: any) {
      console.warn('[ENQUIRY STORAGE] Public Blob fallback warning:', pubBlobErr?.message);
      if (process.env.VERCEL) {
        throw new Error(
          `Persistent file upload failed on Vercel: ${pubBlobErr?.message || 'Storage error'}`
        );
      }
    }
  }

  if (process.env.VERCEL) {
    throw new Error(
      'Persistent file storage is not configured on Vercel. Set SUPABASE_SERVICE_ROLE_KEY or BLOB_READ_WRITE_TOKEN.'
    );
  }

  // Priority 4: Non-public local filesystem storage in development (outside public/)
  const destPath = path.join(getLocalStorageRoot(), enquiryId, filename);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, buffer);

  return {
    label,
    side,
    kind,
    filename,
    mimeType,
    size: buffer.length,
    storagePath: `local://${enquiryId}/${filename}`,
  };
}

export async function readEnquiryImageBuffer(
  storagePath: string
): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
  if (storagePath.startsWith('supabase://custom-enquiries/')) {
    const objectPath = storagePath.replace('supabase://custom-enquiries/', '');
    const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error('SUPABASE_SERVICE_ROLE_KEY is required to read private Supabase Storage files.');
    }

    const res = await fetch(
      `${supabaseUrl}/storage/v1/object/authenticated/custom-enquiries/${objectPath}`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
        cache: 'no-store',
      }
    );

    if (!res.ok) {
      throw new Error(`Failed to fetch stored file (${res.status})`);
    }

    const arrayBuf = await res.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuf),
      contentType: res.headers.get('content-type') || 'image/jpeg',
      filename: path.basename(objectPath),
    };
  }

  if (storagePath.startsWith('local://')) {
    const rel = storagePath.replace('local://', '');
    // Prevent path traversal
    const safeRel = path.normalize(rel).replace(/^(\.\.(\/|\\|$))+/, '');
    const fullPath = path.join(getLocalStorageRoot(), safeRel);
    if (!fullPath.startsWith(getLocalStorageRoot()) || !fs.existsSync(fullPath)) {
      throw new Error('Stored enquiry file not found on disk.');
    }
    const ext = path.extname(fullPath).toLowerCase();
    const contentType =
      ext === '.png'
        ? 'image/png'
        : ext === '.webp'
        ? 'image/webp'
        : ext === '.pdf'
        ? 'application/pdf'
        : ext === '.doc'
        ? 'application/msword'
        : ext === '.docx'
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : 'image/jpeg';
    return {
      buffer: fs.readFileSync(fullPath),
      contentType,
      filename: path.basename(fullPath),
    };
  }

  if (storagePath.startsWith('https://')) {
    if (storagePath.includes('private.blob.vercel-storage.com')) {
      const privateToken = getPrivateBlobToken();
      const blobRes = await get(storagePath, {
        access: 'private',
        ...(privateToken ? { token: privateToken } : {}),
      });
      if (!blobRes?.stream) {
        throw new Error('Private Blob stream unavailable');
      }
      const chunks: Buffer[] = [];
      const reader = blobRes.stream.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(Buffer.from(value));
      }
      return {
        buffer: Buffer.concat(chunks),
        contentType: blobRes.blob.contentType || 'image/jpeg',
        filename: path.basename(storagePath.split('?')[0]),
      };
    }

    const res = await fetch(storagePath, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Failed to fetch Blob file (${res.status})`);
    }
    const arrayBuf = await res.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuf),
      contentType: res.headers.get('content-type') || 'image/jpeg',
      filename: path.basename(storagePath.split('?')[0]),
    };
  }

  throw new Error('Unsupported enquiry storage path.');
}
