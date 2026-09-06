import { describe, it, expect } from 'vitest';
import { formatDuration, parseDurationInput } from '@/lib/duration';

describe('formatDuration', () => {
  it('positive: formats under an hour as M:SS', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(1705)).toBe('28:25');
  });

  it('positive: formats an hour or more as H:MM:SS', () => {
    expect(formatDuration(3661)).toBe('1:01:01');
    expect(formatDuration(7200)).toBe('2:00:00');
  });

  it('negative: rounds fractional seconds and clamps negatives to 0', () => {
    expect(formatDuration(59.6)).toBe('1:00');
    expect(formatDuration(-10)).toBe('0:00');
  });
});

describe('parseDurationInput', () => {
  it('positive: parses "M:SS"', () => {
    expect(parseDurationInput('28:25')).toBe(1705);
    expect(parseDurationInput('1:05')).toBe(65);
  });

  it('positive: parses "H:MM:SS"', () => {
    expect(parseDurationInput('1:01:01')).toBe(3661);
  });

  it('positive: a bare number is treated as minutes', () => {
    expect(parseDurationInput('30')).toBe(1800);
    expect(parseDurationInput('2.5')).toBe(150);
  });

  it('negative: empty/invalid input returns null rather than crashing', () => {
    expect(parseDurationInput('')).toBeNull();
    expect(parseDurationInput('   ')).toBeNull();
    expect(parseDurationInput('abc')).toBeNull();
    expect(parseDurationInput('0')).toBeNull();
    expect(parseDurationInput('-5')).toBeNull();
    expect(parseDurationInput('a:b')).toBeNull();
  });
});
