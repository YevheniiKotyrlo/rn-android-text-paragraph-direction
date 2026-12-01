// Reads the screenshot reproduce.sh takes: inside each row's bounds, the mean x of the red pixels (the row's first
// isolated value) and of the blue ones (its second), then lets verdict.mjs decide.
// Usage: node check-direction.mjs <screenshot.png> "<label>=<left>,<top>,<right>,<bottom>"...
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

import { decideVerdict } from './verdict.mjs';

// The values App.tsx puts in each row, first (red) and second (blue).
/** @type {Readonly<Record<string, readonly [string, string]>>} */
const rowValues = {
  'isolated names': ['Anna', 'Bob'],
  'isolated names, writingDirection rtl': ['Anna', 'Bob'],
  'isolated Arabic dates': ['١١ يناير', '١٧ يناير ٢٠٢٥'],
  'control: RLM, then isolated names': ['Anna', 'Bob'],
};

// A glyph pixel of #ff0000 or #0000ff, not one of the antialiased edges that blend into the white or the black dash.
const strongAtLeast = 160;
const otherAtMost = 100;

/**
 * @param {string} message
 * @returns {never}
 */
function fail(message) {
  console.log(`step failed: ${message}`);
  process.exit(2);
}

/**
 * @param {number} left
 * @param {number} up
 * @param {number} upLeft
 */
function paeth(left, up, upLeft) {
  const estimate = left + up - upLeft;
  const toLeft = Math.abs(estimate - left);
  const toUp = Math.abs(estimate - up);
  const toUpLeft = Math.abs(estimate - upLeft);
  if (toLeft <= toUp && toLeft <= toUpLeft) {
    return left;
  }
  return toUp <= toUpLeft ? up : upLeft;
}

/**
 * @param {number} filter
 * @param {number} left
 * @param {number} up
 * @param {number} upLeft
 */
function predictor(filter, left, up, upLeft) {
  switch (filter) {
    case 0:
      return 0;
    case 1:
      return left;
    case 2:
      return up;
    case 3:
      return (left + up) >> 1;
    case 4:
      return paeth(left, up, upLeft);
    default:
      throw new Error(`unknown PNG row filter ${filter}`);
  }
}

/**
 * @param {string} path
 */
function decodePng(path) {
  const file = readFileSync(path);
  if (file.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error(`${path} is not a PNG`);
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let channels = 0;
  const compressed = [];
  while (offset < file.length) {
    const length = file.readUInt32BE(offset);
    const type = file.toString('latin1', offset + 4, offset + 8);
    const body = file.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      const [bitDepth, colorType] = [body[8], body[9]];
      const interlaced = body[12] !== 0;
      if (bitDepth !== 8 || interlaced || (colorType !== 2 && colorType !== 6)) {
        throw new Error(`${path} is not an 8-bit, non-interlaced RGB or RGBA PNG`);
      }
      channels = colorType === 6 ? 4 : 3;
    } else if (type === 'IDAT') {
      compressed.push(body);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  const filtered = inflateSync(Buffer.concat(compressed));
  const stride = width * channels;
  const pixels = Buffer.alloc(height * stride);
  const emptyRow = Buffer.alloc(stride);
  for (let row = 0; row < height; row += 1) {
    const filter = filtered[row * (stride + 1)];
    const line = filtered.subarray(row * (stride + 1) + 1, (row + 1) * (stride + 1));
    const current = pixels.subarray(row * stride, (row + 1) * stride);
    const previous = row > 0 ? pixels.subarray((row - 1) * stride, row * stride) : emptyRow;
    for (let index = 0; index < stride; index += 1) {
      const left = index >= channels ? current[index - channels] : 0;
      const upLeft = index >= channels ? previous[index - channels] : 0;
      current[index] = (line[index] + predictor(filter, left, previous[index], upLeft)) & 0xff;
    }
  }
  return { width, height, channels, pixels };
}

/**
 * @param {string} argument
 * @param {{ width: number, height: number }} image
 */
function parseRowArgument(argument, image) {
  const match = /^(.+)=(\d+),(\d+),(\d+),(\d+)$/.exec(argument);
  if (!match) {
    fail(`"${argument}" is not "<label>=<left>,<top>,<right>,<bottom>"`);
  }
  const label = match[1];
  const [left, top, right, bottom] = match.slice(2).map(Number);
  if (left >= right || top >= bottom || right > image.width || bottom > image.height) {
    fail(`the bounds of "${label}", ${left},${top},${right},${bottom}, are not inside the ${image.width}x${image.height} screenshot`);
  }
  const values = rowValues[label];
  if (values === undefined) {
    fail(`no row of App.tsx is labelled "${label}"`);
  }
  return { label, values, region: { left, top, right, bottom } };
}

/**
 * The count and the mean x of the pixels inside the region that the test accepts.
 * @param {{ width: number, channels: number, pixels: Buffer }} image
 * @param {{ left: number, top: number, right: number, bottom: number }} region
 * @param {(red: number, green: number, blue: number) => boolean} test
 */
function measureColour(image, region, test) {
  let count = 0;
  let sum = 0;
  for (let y = region.top; y < region.bottom; y += 1) {
    for (let x = region.left; x < region.right; x += 1) {
      const index = (y * image.width + x) * image.channels;
      if (test(image.pixels[index], image.pixels[index + 1], image.pixels[index + 2])) {
        count += 1;
        sum += x;
      }
    }
  }
  return { count, centre: count === 0 ? Number.NaN : sum / count };
}

/** @type {(red: number, green: number, blue: number) => boolean} */
const isRed = (red, green, blue) => red >= strongAtLeast && green <= otherAtMost && blue <= otherAtMost;
/** @type {(red: number, green: number, blue: number) => boolean} */
const isBlue = (red, green, blue) => blue >= strongAtLeast && red <= otherAtMost && green <= otherAtMost;

/**
 * @param {string[]} argumentList
 */
function main(argumentList) {
  if (argumentList.length < 2) {
    fail('usage: check-direction.mjs <screenshot.png> "<label>=<left>,<top>,<right>,<bottom>"...');
  }
  const [path, ...rowArguments] = argumentList;
  let image;
  try {
    image = decodePng(path);
  } catch (error) {
    fail(`reading ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const rows = rowArguments.map((argument) => {
    const { label, values, region } = parseRowArgument(argument, image);
    const red = measureColour(image, region, isRed);
    const blue = measureColour(image, region, isBlue);
    return {
      label,
      first: values[0],
      second: values[1],
      firstPixels: red.count,
      secondPixels: blue.count,
      firstCentre: red.centre,
      secondCentre: blue.centre,
    };
  });
  const { exitCode, lines } = decideVerdict(rows);
  for (const line of lines) {
    console.log(line);
  }
  process.exit(exitCode);
}

main(process.argv.slice(2));
