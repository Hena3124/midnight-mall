import { describe, expect, it } from 'vitest';
import { moveItem } from '../src/ui/reorder';

describe('moveItem (drag to reorder the relay chain)', () => {
  it('moves forward and backward', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
  });
  it('is a no-op for the same index and never mutates the input', () => {
    const a = ['a', 'b'];
    expect(moveItem(a, 1, 1)).toEqual(['a', 'b']);
    moveItem(a, 0, 1);
    expect(a).toEqual(['a', 'b']);
  });
});
