// Runs verdict.mjs over made-up readings in each state: node --test verdict.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { decideVerdict } from './verdict.mjs';

/**
 * @param {string} label
 * @param {number} firstCentre
 * @param {number} secondCentre
 * @param {number} [pixels]
 */
function row(label, firstCentre, secondCentre, pixels = 400) {
  return { label, first: 'Anna', second: 'Bob', firstPixels: pixels, secondPixels: pixels, firstCentre, secondCentre };
}

const control = row('control: RLM, then isolated names', 900, 700);

test('every case row left to right exits 1', () => {
  const verdict = decideVerdict([
    row('isolated names', 700, 900),
    row('isolated names, writingDirection rtl', 700, 900),
    row('isolated Arabic dates', 600, 900),
    control,
  ]);
  assert.equal(verdict.exitCode, 1);
  assert.match(verdict.lines.at(-1) ?? '', /^SUMMARY: with I18nManager.isRTL true, 3 of 3 rows/);
});

test('every case row right to left exits 0', () => {
  const verdict = decideVerdict([
    row('isolated names', 900, 700),
    row('isolated names, writingDirection rtl', 900, 700),
    row('isolated Arabic dates', 900, 600),
    control,
  ]);
  assert.equal(verdict.exitCode, 0);
  assert.match(verdict.lines.at(-1) ?? '', /^SUMMARY: with I18nManager.isRTL true, all 3 rows/);
});

test('half fixed: one case row still left to right exits 1 and names it', () => {
  const verdict = decideVerdict([
    row('isolated names', 900, 700),
    row('isolated names, writingDirection rtl', 900, 700),
    row('isolated Arabic dates', 600, 900),
    control,
  ]);
  assert.equal(verdict.exitCode, 1);
  assert.match(verdict.lines.at(-1) ?? '', /1 of 3 rows .*\("isolated Arabic dates"\)/);
});

test('a control row laid out left to right exits 2: the screen shows no right-to-left paragraph', () => {
  const verdict = decideVerdict([row('isolated names', 700, 900), row('control: RLM, then isolated names', 700, 900)]);
  assert.equal(verdict.exitCode, 2);
  assert.match(verdict.lines.at(-1) ?? '', /^step failed: /);
});

test('a row with too few coloured pixels exits 2', () => {
  const verdict = decideVerdict([row('isolated names', 700, 900, 3), control]);
  assert.equal(verdict.exitCode, 2);
  assert.match(verdict.lines.at(-1) ?? '', /^step failed: "isolated names" holds 3 red/);
});

test('no control row exits 2', () => {
  const verdict = decideVerdict([row('isolated names', 700, 900)]);
  assert.equal(verdict.exitCode, 2);
});

test('no case row exits 2', () => {
  const verdict = decideVerdict([control]);
  assert.equal(verdict.exitCode, 2);
});

test('each row line names its order on screen', () => {
  const verdict = decideVerdict([row('isolated names', 700, 900), control]);
  assert.equal(
    verdict.lines[0],
    '"isolated names": red "Anna" centred at x=700, blue "Bob" at x=900: the first value is on the left, as a' +
      ' left-to-right paragraph puts it',
  );
  assert.equal(
    verdict.lines[1],
    '"control: RLM, then isolated names": red "Anna" centred at x=900, blue "Bob" at x=700: the first value is on the' +
      ' right, as a right-to-left paragraph puts it',
  );
});
