import {
  ASCII_STYLES,
  COLOR_THEMES,
  TOTAL_TWINKLE_FRAMES,
  TREE_DESIGNS,
} from './presets';
import {
  LiveActivityPayload,
  RenderedTreeFrame,
  TreePreferences,
} from './types';

function normalizeFrame(frameIndex: number, twinklingEnabled: boolean): number {
  if (!twinklingEnabled) {
    return 0;
  }
  return ((frameIndex % TOTAL_TWINKLE_FRAMES) + TOTAL_TWINKLE_FRAMES) % TOTAL_TWINKLE_FRAMES;
}

/**
 * Adds deterministic, gentle snowfall characters into leading/trailing margin spaces
 * around the tree so character alignment of the tree itself never shifts.
 */
function applySnowfall(
  lines: string[],
  snowChars: [string, string, string],
  frame: number
): string[] {
  const paddedLines = lines.map((line) => `  ${line}  `);
  const width = Math.max(...paddedLines.map((l) => l.length));

  return paddedLines.map((rawLine, rowIdx) => {
    const chars = rawLine.padEnd(width, ' ').split('');
    // Keep the trunk row mostly clean near the base
    if (rowIdx === paddedLines.length - 1) {
      return chars.join('');
    }

    // Determine deterministic snow columns in the outer margin only
    const leftFlakeCol = (rowIdx * 3 + frame * 2) % 3;
    const rightFlakeCol = width - 1 - ((rowIdx * 2 + frame * 3 + 1) % 3);

    const shouldPlaceLeft = (rowIdx + frame) % 2 === 0;
    const shouldPlaceRight = (rowIdx + frame + 1) % 2 === 0;

    if (shouldPlaceLeft && chars[leftFlakeCol] === ' ') {
      const charIdx = (rowIdx + frame) % snowChars.length;
      chars[leftFlakeCol] = snowChars[charIdx] ?? '·';
    }

    if (shouldPlaceRight && chars[rightFlakeCol] === ' ') {
      const charIdx = (rowIdx + frame + 1) % snowChars.length;
      chars[rightFlakeCol] = snowChars[charIdx] ?? '·';
    }

    return chars.join('');
  });
}

export function generateTreeFrame(
  prefs: TreePreferences,
  rawFrameIndex: number
): RenderedTreeFrame {
  const design = TREE_DESIGNS[prefs.designId];
  const style = ASCII_STYLES[prefs.styleId];
  const frame = normalizeFrame(rawFrameIndex, prefs.twinklingEnabled);

  const starChar = style.stars[frame] ?? style.stars[0];
  const ornamentAChar = style.ornamentA[frame] ?? style.ornamentA[0];
  const ornamentBChar = style.ornamentB[frame] ?? style.ornamentB[0];

  const baseLines = design.template.map((row) => {
    let out = '';
    for (const token of row) {
      switch (token) {
        case 'S':
          out += starChar;
          break;
        case 'L':
          out += style.leftEdge;
          break;
        case 'R':
          out += style.rightEdge;
          break;
        case 'F':
          out += style.foliage;
          break;
        case 'A':
          out += ornamentAChar;
          break;
        case 'B':
          out += ornamentBChar;
          break;
        case 'G':
          out += style.garland;
          break;
        case 'T':
          out += style.trunk;
          break;
        case 'P':
          out += style.base;
          break;
        default:
          out += token;
          break;
      }
    }
    return out;
  });

  // Pad every row symmetrically to uniform width so monospaced alignment stays locked
  const maxWidth = Math.max(...baseLines.map((l) => l.length));
  const alignedLines = baseLines.map((line) => {
    const diff = maxWidth - line.length;
    const leftPad = Math.floor(diff / 2);
    const rightPad = diff - leftPad;
    return `${' '.repeat(leftPad)}${line}${' '.repeat(rightPad)}`;
  });

  const finalLines = prefs.snowfallEnabled
    ? applySnowfall(alignedLines, style.snowChars, frame)
    : alignedLines;

  const compactSymbol = style.compactSymbols[frame] ?? style.compactSymbols[0];
  const compactLeading = `${style.leftEdge}${starChar}${style.rightEdge}`;
  const compactTrailing = prefs.snowfallEnabled
    ? `${compactSymbol}${style.snowChars[frame % style.snowChars.length] ?? '·'}`
    : compactSymbol;
  const minimalSymbol = starChar;

  return {
    lines: finalLines,
    compactLeading,
    compactTrailing,
    minimalSymbol,
    frameIndex: frame,
  };
}

export function buildLiveActivityPayload(
  prefs: TreePreferences,
  frameIndex: number
): LiveActivityPayload {
  const design = TREE_DESIGNS[prefs.designId];
  const theme = COLOR_THEMES[prefs.themeId];
  const rendered = generateTreeFrame(prefs, frameIndex);

  const frameCount = prefs.twinklingEnabled ? TOTAL_TWINKLE_FRAMES : 1;
  const precomputed = Array.from({ length: frameCount }, (_, idx) =>
    generateTreeFrame(prefs, idx)
  );

  return {
    designName: design.name,
    treeLines: rendered.lines,
    compactLeading: rendered.compactLeading,
    compactTrailing: rendered.compactTrailing,
    minimalSymbol: rendered.minimalSymbol,
    allFrames: precomputed.map((f) => f.lines),
    allCompactLeading: precomputed.map((f) => f.compactLeading),
    allCompactTrailing: precomputed.map((f) => f.compactTrailing),
    allMinimalSymbols: precomputed.map((f) => f.minimalSymbol),
    subtitle: prefs.subtitle.trim() || 'Merry & Bright',
    frameIndex: rendered.frameIndex,
    twinklingEnabled: prefs.twinklingEnabled,
    snowfallEnabled: prefs.snowfallEnabled,
    backgroundGpsEnabled: prefs.backgroundGpsEnabled,
    foliageHex: theme.foliageHex,
    starHex: theme.starHex,
    ornamentPrimaryHex: theme.ornamentPrimaryHex,
    ornamentSecondaryHex: theme.ornamentSecondaryHex,
    trunkHex: theme.trunkHex,
    snowHex: theme.snowHex,
    backgroundHex: theme.backgroundHex,
    accentHex: theme.accentHex,
  };
}

export type CharacterRole =
  | 'star'
  | 'ornamentPrimary'
  | 'ornamentSecondary'
  | 'trunk'
  | 'snow'
  | 'foliage'
  | 'space';

const STAR_SET = new Set(['★', '✶', '✦']);
const ORNAMENT_PRIMARY_SET = new Set(['o', 'O', '@', '◉', '✧']);
const ORNAMENT_SECONDARY_SET = new Set(['+', '°', '~']);
const TRUNK_SET = new Set(['|', '=']);
const SNOW_SET = new Set(['·', '˙', '❄', '˚', ',', '.']);

/**
 * Classifies each ASCII/Unicode character so React Native and SwiftUI
 * render identical colorized glowing Christmas trees.
 */
export function classifyTreeCharacter(
  char: string,
  rowIndex: number,
  colIndex: number,
  totalRows: number,
  lineLength = 0,
  snowfallEnabled = false
): CharacterRole {
  if (char === ' ') {
    return 'space';
  }
  if (
    snowfallEnabled &&
    lineLength > 4 &&
    (colIndex < 2 || colIndex >= lineLength - 2)
  ) {
    return 'snow';
  }
  if (rowIndex === 0 && (STAR_SET.has(char) || char === '*' || char === '+' || char === '^')) {
    return 'star';
  }
  if (rowIndex === totalRows - 1 && TRUNK_SET.has(char)) {
    return 'trunk';
  }
  if (STAR_SET.has(char)) {
    return 'star';
  }
  if (ORNAMENT_PRIMARY_SET.has(char)) {
    return (rowIndex + colIndex) % 2 === 0 ? 'ornamentPrimary' : 'ornamentSecondary';
  }
  if (ORNAMENT_SECONDARY_SET.has(char)) {
    return 'ornamentSecondary';
  }
  if (SNOW_SET.has(char)) {
    return 'snow';
  }
  if (TRUNK_SET.has(char)) {
    return 'trunk';
  }
  return 'foliage';
}
