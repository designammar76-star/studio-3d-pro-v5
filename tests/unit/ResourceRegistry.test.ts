import { describe, expect, it, vi } from 'vitest';
import { ResourceRegistry } from '../../src/engine/resources/ResourceRegistry';

describe('ResourceRegistry', () => {
  it('disposes a resource only when ref count reaches zero', () => {
    const registry = new ResourceRegistry();
    const res = { dispose: vi.fn() };

    registry.register(res);
    registry.register(res);
    expect(registry.getRefCount(res)).toBe(2);

    registry.release(res);
    expect(res.dispose).not.toHaveBeenCalled();
    expect(registry.getRefCount(res)).toBe(1);

    registry.release(res);
    expect(res.dispose).toHaveBeenCalledTimes(1);
    expect(registry.size).toBe(0);
  });

  it('disposes all registered resources cleanly on disposeAll', () => {
    const registry = new ResourceRegistry();
    const a = { dispose: vi.fn() };
    const b = { dispose: vi.fn() };
    registry.register(a);
    registry.register(b);

    registry.disposeAll();
    expect(a.dispose).toHaveBeenCalledTimes(1);
    expect(b.dispose).toHaveBeenCalledTimes(1);
    expect(registry.size).toBe(0);
  });
});
