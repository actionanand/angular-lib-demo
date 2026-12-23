import { DropboxSyncError } from './contracts';
import { compressBackup, compressionMagic, decompressBackup, startsWith } from './compression';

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

export async function sealBackup(blob: Blob, password: string, limit: number, signal?: AbortSignal): Promise<Blob> {
  if (blob.size + 57 > limit) throw new DropboxSyncError('too-large');
  const header = new Uint8Array(41);
  header.set(magic);
  header[8] = 1;
  new DataView(header.buffer).setUint32(9, cost);
  crypto.getRandomValues(header.subarray(13));
  const key = await derive(password, header.slice(13, 29));
  const input = new Uint8Array(await blob.arrayBuffer());
  try {
    signal?.throwIfAborted();
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: header.slice(29), additionalData: header }, key, input);
    signal?.throwIfAborted();
    return new Blob([header, cipher]);
  } finally { input.fill(0); }
}

export async function encodeBackup(blob: Blob, storedLimit: number, decodedLimit: number, password?: string,
  compression = false, signal?: AbortSignal): Promise<Blob> {
  if (blob.size > decodedLimit) throw new DropboxSyncError('too-large');
  if (!compression) {
    if (password) return sealBackup(blob, password, storedLimit, signal);
    if (blob.size > storedLimit) throw new DropboxSyncError('too-large');
    const prefix = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
    if (startsWith(prefix, magic) || startsWith(prefix, compressionMagic)) throw new DropboxSyncError('invalid-backup');
    return blob;
  }
  const frame = await compressBackup(blob, storedLimit, signal);
  if (!password) return frame;
  if (storedSize(frame.size) > storedLimit) throw new DropboxSyncError('too-large');
  const header = new Uint8Array(45);
  header.set(magic);
  header[8] = 3;
  const fields = new DataView(header.buffer);
  fields.setUint32(9, cost);
  fields.setBigUint64(37, BigInt(frame.size));
  crypto.getRandomValues(header.subarray(13, 37));
  const key = await recordKey(password, header);
  const nonce = recordNonce(header);
  const chunks: BlobPart[] = [header];
  for (let index = 0; index <= Math.ceil(frame.size / recordSize); index++) {
    const offset = index * recordSize;
    const input = new Uint8Array(await frame.slice(offset, offset + recordSize).arrayBuffer());
    try {
      signal?.throwIfAborted();
      new DataView(nonce.buffer).setUint32(8, index);
      chunks.push(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: header }, key, input));
    } finally { input.fill(0); }
  }
  signal?.throwIfAborted();
  return new Blob(chunks);
}

export async function openBackup(blob: Blob, limit: number, password?: string,
  requireEncryption = false, signal?: AbortSignal, decodedLimit = limit): Promise<Blob> {
  if (blob.size > limit) throw new DropboxSyncError('too-large');
  const probe = new Uint8Array(await blob.slice(0, 45).arrayBuffer());
  if (!startsWith(probe, magic)) {
    if (requireEncryption) throw new DropboxSyncError('invalid-backup');
    if (startsWith(probe, compressionMagic)) return decompressBackup(blob, decodedLimit, signal);
    if (blob.size > decodedLimit) throw new DropboxSyncError('too-large');
    return blob;
  }
  if (probe.length < 13) throw new DropboxSyncError('invalid-backup');
  const version = probe[8];
  const fields = new DataView(probe.buffer);
  if ((version !== 1 && version !== 2 && version !== 3) || fields.getUint32(9) !== cost) {
    throw new DropboxSyncError('unsupported-encryption');
  }
  if (!password) throw new DropboxSyncError('password-required');
  if (version === 1) {
    if (blob.size < 57) throw new DropboxSyncError('invalid-backup');
    if (blob.size - 57 > decodedLimit) throw new DropboxSyncError('too-large');
    const header = probe.slice(0, 41);
    const key = await derive(password, header.slice(13, 29));
    signal?.throwIfAborted();
    const clear = new Uint8Array(await decrypt(key, header.slice(29), header, await blob.slice(41).arrayBuffer()));
    try {
      signal?.throwIfAborted();
      return new Blob([clear]);
    } finally { clear.fill(0); }
  }
  if (probe.length !== 45) throw new DropboxSyncError('invalid-backup');
  const size = fields.getBigUint64(37);
  if (size > 0x7fffffffffffffffn) throw new DropboxSyncError('invalid-backup');
  if (size > BigInt(version === 3 ? limit : Math.min(limit, decodedLimit))) throw new DropboxSyncError('too-large');
  const length = Number(size);
  const records = Math.ceil(length / recordSize);
  if (records > 0xffffffff || blob.size !== storedSize(length)) throw new DropboxSyncError('invalid-backup');
  const key = await recordKey(password, probe);
  const nonce = recordNonce(probe);
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  try {
    for (let index = 0, offset = 45; index <= records; index++) {
      signal?.throwIfAborted();
      const count = Math.min(recordSize, Math.max(0, length - index * recordSize));
      const end = offset + count + 16;
      new DataView(nonce.buffer).setUint32(8, index);
      chunks.push(new Uint8Array(await decrypt(key, nonce, probe, await blob.slice(offset, end).arrayBuffer())));
      offset = end;
    }
    signal?.throwIfAborted();
    const output = new Blob(chunks);
    return version === 3 ? await decompressBackup(output, decodedLimit, signal) : output;
  } finally {
    chunks.forEach(chunk => chunk.fill(0));
  }
}

function storedSize(length: number): number {
  return 45 + length + 16 * (Math.ceil(length / recordSize) + 1);
}

function recordKey(password: string, header: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const salt = new Uint8Array(23);
  salt.set(encoder.encode('ARDS-v' + header[8]));
  salt.set(header.subarray(13, 29), 7);
  return derive(password, salt);
}

function recordNonce(header: Uint8Array): Uint8Array<ArrayBuffer> {
  const nonce = new Uint8Array(12);
  nonce.set(header.subarray(29, 37));
  return nonce;
}

async function decrypt(key: CryptoKey, iv: Uint8Array<ArrayBuffer>, header: Uint8Array<ArrayBuffer>,
  bytes: ArrayBuffer): Promise<ArrayBuffer> {
  try {
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: header }, key, bytes);
  } catch {
    throw new DropboxSyncError('wrong-password');
  }
}
