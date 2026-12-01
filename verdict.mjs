// Decides the run from where each row's first (red) and second (blue) isolated value sit on screen. A row whose label
// starts with "control:" holds a right-to-left mark before its isolates, so it shows what a right-to-left paragraph
// looks like: its first value must sit right of its second, or the run cannot tell the two directions apart.
// Exit code 1 while a row without the mark puts its first value on the left, 0 once none does, 2 when a row cannot be
// read.

// Fewer pixels of a colour than this say the run is not looking at that value.
const leastPixels = 30;

/**
 * @typedef {object} RowReading
 * @property {string} label
 * @property {string} first the first isolated value's text
 * @property {string} second the second isolated value's text
 * @property {number} firstPixels red pixels inside the row's bounds
 * @property {number} secondPixels blue pixels inside the row's bounds
 * @property {number} firstCentre the mean x of the red pixels
 * @property {number} secondCentre the mean x of the blue pixels
 */

/**
 * @param {RowReading} row
 * @returns {string}
 */
function describeRow(row) {
  const order =
    row.firstCentre < row.secondCentre
      ? 'the first value is on the left, as a left-to-right paragraph puts it'
      : 'the first value is on the right, as a right-to-left paragraph puts it';
  return (
    `"${row.label}": red "${row.first}" centred at x=${row.firstCentre.toFixed(0)},` +
    ` blue "${row.second}" at x=${row.secondCentre.toFixed(0)}: ${order}`
  );
}

/**
 * @param {readonly RowReading[]} rows
 * @returns {{ exitCode: 0 | 1 | 2, lines: string[] }}
 */
function decideVerdict(rows) {
  const lines = [];
  for (const row of rows) {
    if (row.firstPixels < leastPixels || row.secondPixels < leastPixels) {
      lines.push(
        `step failed: "${row.label}" holds ${row.firstPixels} red and ${row.secondPixels} blue pixels,` +
          ` fewer than ${leastPixels}`,
      );
      return { exitCode: 2, lines };
    }
    lines.push(describeRow(row));
  }
  const controls = rows.filter((row) => row.label.startsWith('control:'));
  const cases = rows.filter((row) => !row.label.startsWith('control:'));
  if (controls.length === 0 || cases.length === 0) {
    lines.push('step failed: the run needs at least one control row and one case row');
    return { exitCode: 2, lines };
  }
  const leftToRightControl = controls.find((row) => row.firstCentre <= row.secondCentre);
  if (leftToRightControl !== undefined) {
    lines.push(
      `step failed: "${leftToRightControl.label}" puts its first value on the left too, so this screen shows no` +
        ' right-to-left paragraph to compare with',
    );
    return { exitCode: 2, lines };
  }
  const leftToRight = cases.filter((row) => row.firstCentre < row.secondCentre);
  if (leftToRight.length > 0) {
    lines.push(
      `SUMMARY: with I18nManager.isRTL true, ${leftToRight.length} of ${cases.length} rows lay out their isolated` +
        ` values left to right, first value on the left (${leftToRight.map((row) => `"${row.label}"`).join(', ')});` +
        ' the row that starts with a right-to-left mark puts it on the right',
    );
    return { exitCode: 1, lines };
  }
  lines.push(
    `SUMMARY: with I18nManager.isRTL true, all ${cases.length} rows lay out their isolated values right to left,` +
      ' first value on the right, as the row that starts with a right-to-left mark does',
  );
  return { exitCode: 0, lines };
}

export { decideVerdict, leastPixels };
