import { DropboxSyncError } from './contracts';

const magic = Uint8Array.of(65, 82, 68, 83, 13, 10, 26, 10);
const cost = 600_000;
const recordSize = 1024 * 1024;
export const browserLimit = 64 * recordSize;
const encoder = new TextEncoder();

export async function isProtectedBackup(blob: Blob): Promise<boolean> {
  const header = new Uint8Array(await blob.slice(0, magic.length).arrayBuffer());
  return magic.every((byte, index) => byte === header[index]);
}

export async function dropboxContentHash(blob: Blob, signal?: AbortSignal): Promise<string> {
  const blockSize = 4 * recordSize;
  const digests = new Uint8Array(32 * Math.ceil(blob.size / blockSize));
  for (let offset = 0; offset < blob.size; offset += blockSize) {
    signal?.throwIfAborted();
    const bytes = await blob.slice(offset, offset + blockSize).arrayBuffer();
    digests.set(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), 32 * offset / blockSize);
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', digests));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function derive(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  if (/\p{Surrogate}/u.test(password) || !password) throw new DropboxSyncError('password-required');
  const bytes = encoder.encode(password);
  try {
    const material = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
    return await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: cost, hash: 'SHA-256' },
      material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  } finally {
    bytes.fill(0);
  }
}

export async function sealBackup(blob: Blob, password: string, limit: number): Promise<Blob> {
  if (blob.size + 57 > limit) throw new DropboxSyncError('too-large');
  const header = new Uint8Array(41);
  header.set(magic);
  header[8] = 1;
  new DataView(header.buffer).setUint32(9, cost);
  crypto.getRandomValues(header.subarray(13));
  const key = await derive(password, header.slice(13, 29));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: header.slice(29), additionalData: header }, key, await blob.arrayBuffer());
  return new Blob([header, cipher]);
}

export async function openBackup(blob: Blob, limit: number, password?: string,
  requireEncryption = false, signal?: AbortSignal): Promise<Blob> {
  if (blob.size > limit) throw new DropboxSyncError('too-large');
  const probe = new Uint8Array(await blob.slice(0, 45).arrayBuffer());
  if (!magic.every((byte, i) => byte === probe[i])) {
    if (requireEncryption) throw new DropboxSyncError('invalid-backup');
    return blob;
  }
  if (probe.length < 13) throw new DropboxSyncError('invalid-backup');
  const version = probe[8];
  const fields = new DataView(probe.buffer);
  if ((version !== 1 && version !== 2) || fields.getUint32(9) !== cost) {
    throw new DropboxSyncError('unsupported-encryption');
  }
  if (!password) throw new DropboxSyncError('password-required');
  if (version === 1) {
    if (blob.size < 57) throw new DropboxSyncError('invalid-backup');
    const header = probe.slice(0, 41);
    const key = await derive(password, header.slice(13, 29));
    signal?.throwIfAborted();
    return new Blob([await decrypt(key, header.slice(29), header, await blob.slice(41).arrayBuffer())]);
  }
  if (probe.length !== 45) throw new DropboxSyncError('invalid-backup');
  const size = fields.getBigUint64(37);
  if (size > BigInt(limit)) throw new DropboxSyncError('too-large');
  const length = Number(size);
  const records = Math.ceil(length / recordSize);
  if (blob.size !== 45 + length + 16 * (records + 1)) throw new DropboxSyncError('invalid-backup');
  const salt = new Uint8Array(23);
  salt.set(encoder.encode('ARDS-v2'));
  salt.set(probe.subarray(13, 29), 7);
  const key = await derive(password, salt);
  const nonce = new Uint8Array(12);
  nonce.set(probe.subarray(29, 37));
  const chunks: ArrayBuffer[] = [];
  for (let index = 0, offset = 45; index <= records; index++) {
    signal?.throwIfAborted();
    const count = Math.min(recordSize, length - index * recordSize);
    const end = offset + Math.max(0, count) + 16;
    new DataView(nonce.buffer).setUint32(8, index);
    chunks.push(await decrypt(key, nonce, probe, await blob.slice(offset, end).arrayBuffer()));
    offset = end;
  }
  return new Blob(chunks);
}

async function decrypt(key: CryptoKey, iv: Uint8Array<ArrayBuffer>, header: Uint8Array<ArrayBuffer>,
  bytes: ArrayBuffer): Promise<ArrayBuffer> {
  try {
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: header }, key, bytes);
  } catch {
    throw new DropboxSyncError('wrong-password');
  }
}
