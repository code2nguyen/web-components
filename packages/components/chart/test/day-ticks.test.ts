import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dayTicks, hourTicks } from '../src/day-ticks.ts'

const DAY = 86_400_000
const utc = (text: string) => Date.parse(text)
/** The ticks as days in UTC. */
const days = (from: string, to: string, apart: number, months = false) =>
  dayTicks(utc(from), utc(to), apart * DAY, true, months).map((at) => new Date(at).toISOString().replace('T00:00:00.000Z', ''))

test('every day has a tick when there is room', () => {
  assert.deepEqual(days('2026-01-30', '2026-02-02', 0.3), ['2026-01-30', '2026-01-31', '2026-02-01', '2026-02-02'])
})

test('days that are left out are the same wherever the range starts, and weeks start on a Monday', () => {
  assert.deepEqual(days('2026-01-06', '2026-01-28', 5), ['2026-01-12', '2026-01-19', '2026-01-26'])
  assert.deepEqual(days('2026-01-12', '2026-01-26', 7), ['2026-01-12', '2026-01-19', '2026-01-26'])
  for (const apart of [2, 4, 7, 14]) {
    const all = days('2025-11-20', '2026-03-10', apart)
    assert.deepEqual(
      days('2025-12-31', '2026-03-10', apart),
      all.filter((day) => day >= '2025-12-31'),
    )
    for (let index = 1; index < all.length; index += 1) assert.equal(utc(all[index]) - utc(all[index - 1]), apart * DAY)
  }
})

test('months and years start on their first day', () => {
  assert.deepEqual(days('2025-11-15', '2026-04-15', 20), ['2025-12-01', '2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01'])
  assert.deepEqual(days('2025-11-15', '2026-12-15', 80), ['2026-01-01', '2026-04-01', '2026-07-01', '2026-10-01'])
  assert.deepEqual(days('2019-05-01', '2031-01-01', 1000), ['2020-01-01', '2025-01-01', '2030-01-01'])
  assert.deepEqual(days('2026-01-01', '2026-03-01', 3, true), ['2026-01-01', '2026-02-01', '2026-03-01'])
})

test('without utc they are the midnights of the reader, on both sides of a change of the clock', () => {
  const before = process.env.TZ
  process.env.TZ = 'America/New_York'
  try {
    const found = dayTicks(new Date(2026, 2, 7).getTime(), new Date(2026, 2, 10).getTime(), DAY)
    assert.deepEqual(
      found.map((at) => new Date(at).toISOString()),
      ['2026-03-07T05:00:00.000Z', '2026-03-08T05:00:00.000Z', '2026-03-09T04:00:00.000Z', '2026-03-10T04:00:00.000Z'],
    )
  } finally {
    if (before === undefined) delete process.env.TZ
    else process.env.TZ = before
  }
})

test('hours are those of the clock, with midnight among them, on both sides of a change of the clock', () => {
  const before = process.env.TZ
  process.env.TZ = 'America/New_York'
  try {
    const clock = (from: Date, to: Date, hours: number) =>
      hourTicks(from.getTime(), to.getTime(), hours * 3_600_000).map((at) => `${new Date(at).getDate()}/${new Date(at).getHours()}`)
    assert.deepEqual(clock(new Date(2026, 0, 5, 1), new Date(2026, 0, 6, 13), 4), ['5/6', '5/12', '5/18', '6/0', '6/6', '6/12'])
    // The clock goes from 2 to 3 in the night of 8 March.
    assert.deepEqual(clock(new Date(2026, 2, 7, 23), new Date(2026, 2, 8, 5), 1), ['7/23', '8/0', '8/1', '8/3', '8/4', '8/5'])
    assert.deepEqual(clock(new Date(2026, 2, 7, 21), new Date(2026, 2, 8, 9), 1.2), ['7/22', '8/0', '8/3', '8/6', '8/8'])
    assert.deepEqual(hourTicks(NaN, NaN, 1), [])
  } finally {
    if (before === undefined) delete process.env.TZ
    else process.env.TZ = before
  }
})

test('a range has a date at least, and two where there is room', () => {
  // A few weeks without the first of a month.
  assert.deepEqual(days('2026-01-02', '2026-01-31', 16), ['2026-01-02', '2026-01-18'])
  assert.deepEqual(days('2026-01-06', '2026-01-18', 7.5), ['2026-01-06', '2026-01-14'])
  assert.deepEqual(days('2026-01-06', '2026-01-18', 30), ['2026-01-06'])
  assert.deepEqual(days('2026-02-01', '2029-12-01', 700, true), ['2027-01-01', '2029-01-01'])
  assert.deepEqual(days('2026-02-10', '2027-02-10', 900, true), ['2027-01-01'])
  // A zoom between two days is in the first of them.
  const [from, to] = [utc('2026-01-05T01:00:00Z'), utc('2026-01-05T09:00:00Z')]
  assert.deepEqual(dayTicks(from, to, DAY, true), [from])
  for (let start = 0; start < 60; start += 1)
    for (const length of [1, 3, 9, 28, 59, 200, 1500])
      for (const apart of [0.2, 3, 10, 15, 40, 90, 300, 900]) {
        const found = dayTicks(utc('2025-12-10') + start * DAY, utc('2025-12-10') + (start + length) * DAY, apart * DAY, true, length > 365)
        assert.ok(found.length > 0)
        for (let index = 1; index < found.length; index += 1) assert.ok(found[index] - found[index - 1] >= apart * DAY)
      }
})

test('dates before 1970 are dates too', () => {
  assert.deepEqual(days('1969-07-19', '1969-07-22', 1), ['1969-07-19', '1969-07-20', '1969-07-21', '1969-07-22'])
  assert.equal(hourTicks(utc('1969-07-20T00:00:00Z'), utc('1969-07-21T12:00:00Z'), DAY / 4).length, 7)
})

test('without dates there are no ticks', () => {
  assert.deepEqual(dayTicks(NaN, NaN, DAY), [])
  assert.deepEqual(hourTicks(NaN, NaN, DAY), [])
  assert.deepEqual(dayTicks(8.7e15, 8.8e15, DAY), [])
})
