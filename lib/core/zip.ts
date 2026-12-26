import { crc32, inflateRawSync } from 'node:zlib';

export interface Entry { name: string; bytes: Buffer }

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const UTF8 = 0x0800;
const MAX_ENTRY = 1024 ** 3;

/** A zip file whose entries are stored as they are: photos are compressed already. */
export function writeZip(entries: Entry[]): Buffer {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let at = 0;
  for (const { name, bytes } of entries) {
    const called = Buffer.from(name);
    // From "version needed" to "extra length", which both headers share. The date is 1 January 1980: none is known.
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0);
    shared.writeUInt16LE(UTF8, 2);
    shared.writeUInt16LE(0x21, 8);
    shared.writeUInt32LE(crc32(bytes), 10);
    shared.writeUInt32LE(bytes.length, 14);
    shared.writeUInt32LE(bytes.length, 18);
    shared.writeUInt16LE(called.length, 22);
    const local = Buffer.alloc(4);
    local.writeUInt32LE(LOCAL);
    const head = Buffer.alloc(6);
    head.writeUInt32LE(CENTRAL, 0);
    head.writeUInt16LE(20, 4);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(at, 10);
    parts.push(local, shared, called, bytes);
    central.push(head, shared, tail, called);
    at += 30 + called.length + bytes.length;
  }
  const list = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(END, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, list, end]);
}

/** The entries of a zip file, also one that was packed again by another program. Null when it is damaged or not a zip. */
export function readZip(zip: Buffer): Entry[] | null {
  try {
    const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
    if (end < 0) return null;
    let at = zip.readUInt32LE(end + 16);
    return Array.from({ length: zip.readUInt16LE(end + 10) }, () => {
      if (zip.readUInt32LE(at) !== CENTRAL) throw new Error('not an entry');
      const method = zip.readUInt16LE(at + 10);
      const sum = zip.readUInt32LE(at + 16);
      const size = zip.readUInt32LE(at + 20);
      const named = zip.readUInt16LE(at + 28);
      const local = zip.readUInt32LE(at + 42);
      const name = zip.toString('utf8', at + 46, at + 46 + named);
      at += 46 + named + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
      const from = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const packed = zip.subarray(from, from + size);
      const bytes = method === 0 ? packed : method === 8 ? inflateRawSync(packed, { maxOutputLength: MAX_ENTRY }) : null;
      if (!bytes || crc32(bytes) !== sum) throw new Error('damaged');
      return { name, bytes };
    });
  } catch {
    return null;
  }
}
