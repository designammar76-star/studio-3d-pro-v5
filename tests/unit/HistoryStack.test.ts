import { describe, expect, it } from 'vitest';
import { HistoryStack } from '../../src/application/history/HistoryStack';

describe('HistoryStack', () => {
  it('executes, undoes, and redoes commands accurately', () => {
    const history = new HistoryStack();
    let value = 0;

    history.execute({
      label: 'inc',
      execute: () => { value += 5; },
      undo: () => { value -= 5; },
    });

    expect(value).toBe(5);
    expect(history.canUndo).toBe(true);
    expect(history.canRedo).toBe(false);

    expect(history.undo()).toBe(true);
    expect(value).toBe(0);
    expect(history.canRedo).toBe(true);

    expect(history.redo()).toBe(true);
    expect(value).toBe(5);
  });
});
