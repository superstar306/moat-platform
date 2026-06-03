import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto';

export interface LibraryEntry {
  question: string;
  answer: string;
  createdAt: string;
  hits: number;
}

const normalise = (q: string) => q.toLowerCase().replace(/\s+/g, ' ').replace(/[?.!]+$/, '').trim();

/** Replays earlier answers instead of paying for the same generation again. */
export class LearningLibrary {
  private readonly entries = new Map<string, LibraryEntry>();

  static keyFor(repoId: string, question: string): string {
    return createHash('sha256').update(`${repoId}\n${normalise(question)}`).digest('hex');
  }

  get(repoId: string, question: string): LibraryEntry | undefined {
    const entry = this.entries.get(LearningLibrary.keyFor(repoId, question));
    if (entry) entry.hits += 1;
    return entry;
  }

  put(repoId: string, question: string, answer: string, now = new Date()): void {
    this.entries.set(LearningLibrary.keyFor(repoId, question), {
      question,
      answer,
      createdAt: now.toISOString(),
      hits: 0,
    });
  }

  get size(): number {
    return this.entries.size;
  }

  /** AES-256-GCM export for offline use: salt(16) | iv(12) | tag(16) | ciphertext. */
  exportEncrypted(passphrase: string): Buffer {
    const salt = randomBytes(16);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', scryptSync(passphrase, salt, 32), iv);
    const body = Buffer.concat([cipher.update(JSON.stringify([...this.entries])), cipher.final()]);
    return Buffer.concat([salt, iv, cipher.getAuthTag(), body]);
  }

  static importEncrypted(blob: Buffer, passphrase: string): LearningLibrary {
    const salt = blob.subarray(0, 16);
    const iv = blob.subarray(16, 28);
    const tag = blob.subarray(28, 44);
    const decipher = createDecipheriv('aes-256-gcm', scryptSync(passphrase, salt, 32), iv);
    decipher.setAuthTag(tag);
    const json = Buffer.concat([decipher.update(blob.subarray(44)), decipher.final()]).toString();
    const library = new LearningLibrary();
    for (const [key, entry] of JSON.parse(json) as [string, LibraryEntry][]) library.entries.set(key, entry);
    return library;
  }
}
