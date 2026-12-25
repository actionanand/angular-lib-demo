import { DropboxSyncError } from './contracts';

export const compressionMagic = Uint8Array.of(65, 82, 71, 90, 13, 10, 26, 10);
const frameSize = 18;
const gzipHeader = Uint8Array.of(31, 139, 8, 0);
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value;
});

export function startsWith(bytes: Uint8Array, prefix: Uint8Array): boolean {
  return prefix.every((value, index) => value === bytes[index]);
}

export async function compressBackup(blob: Blob, limit: number, signal?: AbortSignal): Promise<Blob> {
  const header = new Uint8Array(frameSize);
  header.set(compressionMagic);
  header.set([1, 1], 8);
  new DataView(header.buffer).setBigUint64(10, BigInt(blob.size));
  if (limit < frameSize + 20) throw new DropboxSyncError('too-large');
  const gzip = new CompressionStream('gzip');
  return new Blob([header, ...await collect(blob.stream().pipeThrough(gzip), limit - frameSize, signal)]);
}

export async function decompressBackup(blob: Blob, limit: number, signal?: AbortSignal): Promise<Blob> {
  if (blob.size < frameSize + 20) throw new DropboxSyncError('invalid-backup');
  const header = new Uint8Array(await blob.slice(0, frameSize + 10).arrayBuffer());
  if (!startsWith(header, compressionMagic) || header[8] !== 1 || header[9] !== 1
      || !startsWith(header.subarray(frameSize), gzipHeader)) throw new DropboxSyncError('invalid-backup');
  const declared = new DataView(header.buffer).getBigUint64(10);
  if (declared > 0x7fffffffffffffffn) throw new DropboxSyncError('invalid-backup');
  if (declared > BigInt(limit)) throw new DropboxSyncError('too-large');
  const footer = new DataView(await blob.slice(-8).arrayBuffer());
  if (footer.getUint32(4, true) !== Number(declared & 0xffffffffn)) throw new DropboxSyncError('invalid-backup');

  // Supply only the raw DEFLATE segment. The Compression Standard requires EOF at its final block.
  // A bounded source chunk limits speculative output in the platform stream.
  let offset = frameSize + 10;
  const end = blob.size - 8;
  const input = new ReadableStream<Uint8Array<ArrayBuffer>>({
    async pull(controller) {
      signal?.throwIfAborted();
      if (offset === end) return controller.close();
      const next = Math.min(offset + 4096, end);
      controller.enqueue(new Uint8Array(await blob.slice(offset, next).arrayBuffer()));
      offset = next;
    },
  });
  let crc = 0xffffffff;
  const chunks = await collect(input.pipeThrough(new DecompressionStream('deflate-raw')), Number(declared), signal, bytes => {
    for (const value of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ value) & 255];
  });
  try {
    const output = new Blob(chunks);
    if (BigInt(output.size) !== declared || ((crc ^ 0xffffffff) >>> 0) !== footer.getUint32(0, true)) {
      throw new DropboxSyncError('invalid-backup');
    }
    return output;
  } finally {
    chunks.forEach(chunk => chunk.fill(0));
  }
}

async function collect(stream: ReadableStream<Uint8Array<ArrayBuffer>>, limit: number, signal?: AbortSignal,
  inspect?: (bytes: Uint8Array<ArrayBuffer>) => void): Promise<Uint8Array<ArrayBuffer>[]> {
  const reader = stream.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  signal?.addEventListener('abort', cancel, { once: true });
  let size = 0;
  try {
    signal?.throwIfAborted();
    for (let result = await reader.read(); !result.done; result = await reader.read()) {
      signal?.throwIfAborted();
      chunks.push(result.value);
      size += result.value.length;
      if (size > limit) throw new DropboxSyncError(inspect ? 'invalid-backup' : 'too-large');
      inspect?.(result.value);
    }
    signal?.throwIfAborted();
    return chunks;
  } catch (error) {
    chunks.forEach(chunk => chunk.fill(0));
    await reader.cancel().catch(() => undefined);
    signal?.throwIfAborted();
    throw error instanceof DropboxSyncError ? error : new DropboxSyncError('invalid-backup');
  } finally {
    signal?.removeEventListener('abort', cancel);
    reader.releaseLock();
  }
}
