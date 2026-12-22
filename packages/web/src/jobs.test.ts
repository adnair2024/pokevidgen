import { describe, expect, it } from 'vitest';
import { lineSplitter } from './jobs.js';

const collect = () => {
  const lines: string[] = [];
  return { lines, splitter: lineSplitter((l) => lines.push(l)) };
};

describe('lineSplitter', () => {
  it('joins a line that arrives in two chunks', () => {
    const { lines, splitter } = collect();
    splitter.push('Rendering… 4');
    splitter.push('5%\nRendering… 50%\n');
    expect(lines).toEqual(['Rendering… 45%', 'Rendering… 50%']);
  });

  it('keeps the unfinished tail until flush, and drops blank lines and CRs', () => {
    const { lines, splitter } = collect();
    splitter.push(Buffer.from('one\r\n\r\ntwo'));
    expect(lines).toEqual(['one']);
    splitter.flush();
    expect(lines).toEqual(['one', 'two']);
    splitter.flush();
    expect(lines).toEqual(['one', 'two']);
  });
});
