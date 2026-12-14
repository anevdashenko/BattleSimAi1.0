import { BrowserLocalStorage, MemoryStorage, type KeyValueStorage } from '@Infrastructure/storage/keyValueStorage';

export const PROGRESS_KEY = 'battleSimBuilder.progress';
type StorageIssue = 'read' | 'write' | 'invalid';

function isLevelId(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
}

export class ProgressService {
  private readonly completed = new Set<number>();
  private issue?: StorageIssue;

  static browser(): ProgressService {
    try {
      return new ProgressService(new BrowserLocalStorage());
    } catch {
      const service = new ProgressService(new MemoryStorage());
      service.issue = 'read';
      return service;
    }
  }

  constructor(private storage: KeyValueStorage) {
    this.refresh();
  }

  get storageIssue() {
    return this.issue;
  }

  isCompleted(id: number): boolean {
    return this.completed.has(id);
  }

  private serialize() {
    return JSON.stringify({ version: 1, completed: [...this.completed].sort((a, b) => a - b) });
  }

  private fallback(issue: StorageIssue) {
    this.issue = issue;
    this.storage = new MemoryStorage();
    this.storage.setItem(PROGRESS_KEY, this.serialize());
  }

  private refresh() {
    let raw: string | null;
    try {
      raw = this.storage.getItem(PROGRESS_KEY);
    } catch {
      this.fallback('read');
      return;
    }
    if (raw === null) return;
    try {
      const save = JSON.parse(raw);
      if (save?.version !== 1 || !Array.isArray(save.completed)) {
        this.fallback('invalid');
        return;
      }
      for (const id of save.completed) if (isLevelId(id)) this.completed.add(id);
    } catch {
      this.fallback('invalid');
    }
  }

  recordResult(id: number, rank: number): void {
    if (!isLevelId(id)) throw new Error('Invalid level ID');
    if (rank !== 1 || this.completed.has(id)) return;
    this.refresh();
    this.completed.add(id);
    try {
      this.storage.setItem(PROGRESS_KEY, this.serialize());
    } catch {
      this.fallback('write');
    }
  }
}
