import { describe, expect, it } from 'vitest';
import { parseYouTubeUrl } from './parseYouTubeId';
import { formatTime, segmentIndex, segmentRange } from './segments';

describe('parseYouTubeUrl', () => {
  const id = 'dQw4w9WgXcQ';
  it('parses common formats', () => {
    expect(parseYouTubeUrl(`https://www.youtube.com/watch?v=${id}`)?.id).toBe(id);
    expect(parseYouTubeUrl(`https://youtu.be/${id}?t=90`)).toEqual({ id, start: 90 });
    expect(parseYouTubeUrl(`https://youtube.com/shorts/${id}`)?.id).toBe(id);
    expect(parseYouTubeUrl(`youtube.com/embed/${id}`)?.id).toBe(id);
    expect(parseYouTubeUrl(`https://www.youtube.com/watch?v=${id}&t=1m5s`)?.start).toBe(65);
    expect(parseYouTubeUrl(id)?.id).toBe(id);
  });
  it('rejects invalid', () => {
    expect(parseYouTubeUrl('')).toBeNull();
    expect(parseYouTubeUrl('https://example.com/watch?v=' + id)).toBeNull();
    expect(parseYouTubeUrl('hello')).toBeNull();
  });
});

describe('segments', () => {
  it('computes index/range', () => {
    expect(segmentIndex(0, 60)).toBe(0);
    expect(segmentIndex(59.9, 60)).toBe(0);
    expect(segmentIndex(60, 60)).toBe(1);
    expect(segmentRange(2, 60)).toEqual([120, 180]);
  });
  it('formats time', () => {
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(3725)).toBe('1:02:05');
  });
});
