import { formatDropPostedAt } from '../src/utils/dropTimestamp';

const NOW = Date.parse('2026-07-27T18:00:00.000Z');

describe('formatDropPostedAt', () => {
  test.each([
    ['2026-07-27T17:59:59.000Z', '1s ago'],
    ['2026-07-27T17:54:00.000Z', '6m ago'],
    ['2026-07-27T12:00:00.000Z', '6h ago'],
    ['2026-06-27T18:00:00.000Z', '1 mon ago'],
    [Math.floor(Date.parse('2026-07-27T17:00:00.000Z') / 1000), '1h ago'],
    [{ $date: '2026-07-26T18:00:00.000Z' }, '1d ago'],
  ])('formats %p as %s', (value, expected) => {
    expect(formatDropPostedAt(value, NOW)).toBe(expected);
  });
});
