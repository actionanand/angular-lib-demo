export { browserLimit, encodeBackup, isProtectedBackup, openBackup, sealBackup } from '@ng-ar/backup-core';

export async function dropboxContentHash(blob: Blob, signal?: AbortSignal): Promise<string> {
  const blockSize = 4 * 1024 * 1024;
  const digests = new Uint8Array(32 * Math.ceil(blob.size / blockSize));
  for (let offset = 0; offset < blob.size; offset += blockSize) {
    signal?.throwIfAborted();
    const bytes = await blob.slice(offset, offset + blockSize).arrayBuffer();
    digests.set(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), 32 * offset / blockSize);
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', digests));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}
