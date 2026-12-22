export interface Disposable {
  dispose(): void;
}

interface Entry {
  resource: Disposable;
  refs: number;
}

/**
 * Tracks GPU and runtime resources with reference counting so shared
 * materials/textures are only disposed when the last owner releases them.
 */
export class ResourceRegistry {
  private readonly entries = new Map<Disposable, Entry>();

  register<T extends Disposable>(resource: T): T {
    const existing = this.entries.get(resource);
    if (existing) {
      existing.refs += 1;
    } else {
      this.entries.set(resource, { resource, refs: 1 });
    }
    return resource;
  }

  release(resource: Disposable | null | undefined): void {
    if (!resource) return;
    const entry = this.entries.get(resource);
    if (!entry) return;
    entry.refs -= 1;
    if (entry.refs <= 0) {
      this.entries.delete(resource);
      entry.resource.dispose();
    }
  }

  disposeAll(): void {
    const items = Array.from(this.entries.values());
    this.entries.clear();
    for (const item of items) {
      item.resource.dispose();
    }
  }

  get size(): number {
    return this.entries.size;
  }

  getRefCount(resource: Disposable): number {
    return this.entries.get(resource)?.refs ?? 0;
  }
}
