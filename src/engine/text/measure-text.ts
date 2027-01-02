import { resolveEffectiveFontWeight, resolveVariableAxis } from '@/engine/text/variable-fonts';
import type { TypographyConfig } from '@/model/project-document';

export type TextMeasureFn = (text: string) => number;

export interface MeasuredWord {
  text: string;
  x: number;
  width: number;
}

export interface MeasuredTextLine {
  text: string;
  x: number;
  y: number;
  width: number;
  words: MeasuredWord[];
  isLastInParagraph: boolean;
  isJustified: boolean;
}

export interface MeasuredTextLayout {
  lines: MeasuredTextLine[];
  boundsWidth: number;
  boundsHeight: number;
  lineHeightPx: number;
  fontWeight: number;
  contentMaxWidth: number;
}

/**
 * Applies Raylight's `Type settings` text transformations:
 * `Case` (Uppercase, Lowercase, Title case) and `List style` (Bulleted, Numbered).
 */
export function formatTypographyText(config: TypographyConfig): string {
  let text = config.text;

  if (config.textCase === 'Uppercase') {
    text = text.toUpperCase();
  } else if (config.textCase === 'Lowercase') {
    text = text.toLowerCase();
  } else if (config.textCase === 'Title case') {
    text = text.replace(/\b\w/g, (c) => c.toUpperCase());
  }

  if (config.listStyle === 'Bulleted list') {
    text = text
      .split('\n')
      .map((line) => (line.trim() ? `• ${line}` : line))
      .join('\n');
  } else if (config.listStyle === 'Numbered list') {
    let idx = 1;
    text = text
      .split('\n')
      .map((line) => (line.trim() ? `${idx++}. ${line}` : line))
      .join('\n');
  }

  return text;
}

/**
 * Deterministic proportional advance estimator used in headless/Node verification
 * when Canvas2D is unavailable.
 */
export function createFallbackMeasureFn(
  fontSize: number,
  letterSpacing = 0,
  widthScale = 1,
): TextMeasureFn {
  const narrow = new Set(['i', 'l', 'I', '!', '|', '.', ',', ':', ';', "'", '`', '1']);
  const wide = new Set(['W', 'M', 'w', 'm', 'G', 'O', 'Q', '@', '%']);
  return (text: string): number => {
    if (!text) return 0;
    let total = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      let factor = 0.56;
      if (ch === ' ') factor = 0.28;
      else if (narrow.has(ch)) factor = 0.32;
      else if (wide.has(ch)) factor = 0.84;
      else if (ch >= 'A' && ch <= 'Z') factor = 0.66;
      total += fontSize * factor * widthScale;
      if (i > 0) total += letterSpacing;
    }
    return total;
  };
}

function breakOversizedWord(word: string, maxWidth: number, measure: TextMeasureFn): string[] {
  if (measure(word) <= maxWidth || word.length <= 1) return [word];
  const chunks: string[] = [];
  let start = 0;
  while (start < word.length) {
    let end = start + 1;
    while (end < word.length && measure(word.slice(start, end + 1)) <= maxWidth) {
      end++;
    }
    chunks.push(word.slice(start, end));
    start = end;
  }
  return chunks;
}

function greedyWrapWords(words: string[], maxWidth: number, measure: TextMeasureFn): string[][] {
  if (words.length === 0) return [[]];
  const spaceW = measure(' ');
  const lines: string[][] = [];
  let current: string[] = [];
  let currentW = 0;

  for (const rawWord of words) {
    const pieces = breakOversizedWord(rawWord, maxWidth, measure);
    for (const piece of pieces) {
      const pieceW = measure(piece);
      if (current.length === 0) {
        current = [piece];
        currentW = pieceW;
      } else if (currentW + spaceW + pieceW <= maxWidth + 0.5) {
        current.push(piece);
        currentW += spaceW + pieceW;
      } else {
        lines.push(current);
        current = [piece];
        currentW = pieceW;
      }
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

function wrapParagraphWords(
  paragraph: string,
  maxWidth: number,
  measure: TextMeasureFn,
  wrapStyle: TypographyConfig['wrapStyle'],
): string[][] {
  const trimmed = paragraph.trim();
  if (!trimmed) return [[]];
  const words = trimmed.split(/\s+/);
  const greedy = greedyWrapWords(words, maxWidth, measure);
  if (greedy.length <= 1 || wrapStyle === 'Auto') return greedy;

  if (wrapStyle === 'Pretty') {
    const out = greedy.map((l) => [...l]);
    const last = out[out.length - 1];
    const prev = out[out.length - 2];
    if (last.length === 1 && prev.length >= 3) {
      const lastW = measure(last[0]);
      if (lastW < maxWidth * 0.38) {
        const candidateLast = [prev[prev.length - 1], ...last];
        if (measure(candidateLast.join(' ')) <= maxWidth) {
          prev.pop();
          out[out.length - 1] = candidateLast;
        }
      }
    }
    return out;
  }

  // wrapStyle === 'Balance': binary-search tightest target width preserving the same line count
  const targetLineCount = greedy.length;
  let lo = Math.max(16, maxWidth * 0.4);
  let hi = maxWidth;
  let best = greedy;
  for (let iter = 0; iter < 10; iter++) {
    const mid = (lo + hi) * 0.5;
    const trial = greedyWrapWords(words, mid, measure);
    if (trial.length <= targetLineCount) {
      best = trial;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return best;
}

export function truncateLineToWidth(line: string, maxWidth: number, measure: TextMeasureFn): string {
  if (!line || measure(line) <= maxWidth) return line;
  const ellipsis = '…';
  const ellW = measure(ellipsis);
  if (ellW >= maxWidth) return ellipsis;
  let lo = 0;
  let hi = line.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(line.slice(0, mid)) + ellW <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return `${line.slice(0, lo).trimEnd()}${ellipsis}`;
}

/**
 * Pure, backend-neutral typography layout engine:
 * - Respects `resize` ('Auto' | 'Auto height' | 'Fixed') and `wrapStyle` ('Auto' | 'Pretty' | 'Balance')
 * - Implements true `justify` word spacing distribution (non-last lines of each paragraph)
 * - Supports measured `truncate` ellipsis clipping, `paragraphSpacing`, and `verticalTrim`
 * - Returns deterministic line boxes, per-word X positions, and intrinsic text bounds
 */
export function layoutText(
  config: TypographyConfig,
  boxWidth: number,
  boxHeight: number,
  measureOverride?: TextMeasureFn,
): MeasuredTextLayout {
  const safeW = Math.max(32, boxWidth);
  const safeH = Math.max(32, boxHeight);
  const padX = 4;
  const contentMaxWidth = Math.max(16, safeW - padX * 2);
  const widthScale = resolveVariableAxis(config, 'wdth', 100) / 100;
  const fontWeight = resolveEffectiveFontWeight(config);
  const measure = measureOverride ?? createFallbackMeasureFn(config.fontSize, config.letterSpacing, widthScale);

  const formatted = formatTypographyText(config);
  const paragraphs = formatted.split('\n');
  const lineHeightPx = Math.max(4, config.fontSize * config.lineHeight);

  interface RawLine {
    words: string[];
    paragraphIdx: number;
    isLastInParagraph: boolean;
  }

  const rawLines: RawLine[] = [];
  for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
    const para = paragraphs[pIdx];
    if (config.resize === 'Auto') {
      const words = para.trim() ? para.trim().split(/\s+/) : [];
      rawLines.push({ words, paragraphIdx: pIdx, isLastInParagraph: true });
    } else {
      const wrapped = wrapParagraphWords(para, contentMaxWidth, measure, config.wrapStyle);
      wrapped.forEach((wList, idx) => {
        rawLines.push({
          words: wList,
          paragraphIdx: pIdx,
          isLastInParagraph: idx === wrapped.length - 1,
        });
      });
    }
  }

  // Apply height-aware truncation in Fixed mode
  let clippedByHeight = false;
  let visibleRawLines = rawLines;
  if (config.truncate && config.resize === 'Fixed') {
    const maxFitLines: RawLine[] = [];
    let accH = 0;
    for (let i = 0; i < rawLines.length; i++) {
      const extraParaGap =
        i > 0 && rawLines[i].paragraphIdx !== rawLines[i - 1].paragraphIdx ? config.paragraphSpacing : 0;
      if (maxFitLines.length > 0 && accH + extraParaGap + lineHeightPx > safeH + 0.5) {
        clippedByHeight = true;
        break;
      }
      accH += extraParaGap + lineHeightPx;
      maxFitLines.push(rawLines[i]);
    }
    visibleRawLines = maxFitLines;
  }

  // Compute total height including paragraph spacing
  let totalHeight = 0;
  for (let i = 0; i < visibleRawLines.length; i++) {
    const gap =
      i > 0 && visibleRawLines[i].paragraphIdx !== visibleRawLines[i - 1].paragraphIdx
        ? config.paragraphSpacing
        : 0;
    totalHeight += gap + lineHeightPx;
  }
  const trimOffset =
    config.verticalTrim === 'Cap height to baseline' ? (lineHeightPx - config.fontSize * 0.72) * 0.5 : 0;
  const effectiveHeight = Math.max(config.fontSize * 0.72, totalHeight - trimOffset * 2);

  let cursorY = safeH * 0.5 - effectiveHeight * 0.5 + lineHeightPx * 0.5 - trimOffset;
  if (config.alignV === 'top') {
    cursorY = lineHeightPx * 0.5 - trimOffset;
  } else if (config.alignV === 'bottom') {
    cursorY = safeH - effectiveHeight + lineHeightPx * 0.5 - trimOffset;
  }

  const spaceW = measure(' ');
  const lines: MeasuredTextLine[] = [];
  let maxMeasuredLineW = 0;

  for (let i = 0; i < visibleRawLines.length; i++) {
    const raw = visibleRawLines[i];
    if (i > 0 && raw.paragraphIdx !== visibleRawLines[i - 1].paragraphIdx) {
      cursorY += config.paragraphSpacing;
    }

    let lineText = raw.words.join(' ');
    const isLastVisible = i === visibleRawLines.length - 1;
    let words = [...raw.words];

    if (config.truncate) {
      if (isLastVisible && clippedByHeight) {
        const withEllipsis = truncateLineToWidth(`${lineText}…`, contentMaxWidth, measure);
        lineText = withEllipsis.endsWith('…') ? withEllipsis : `${withEllipsis}…`;
        words = lineText.trim() ? lineText.trim().split(/\s+/) : [];
      } else if (measure(lineText) > contentMaxWidth) {
        lineText = truncateLineToWidth(lineText, contentMaxWidth, measure);
        words = lineText.trim() ? lineText.trim().split(/\s+/) : [];
      }
    }

    const naturalW = measure(lineText);
    const shouldJustify =
      config.alignH === 'justify' &&
      !raw.isLastInParagraph &&
      words.length >= 2 &&
      naturalW < contentMaxWidth;

    const measuredWords: MeasuredWord[] = [];
    let lineX = padX;
    let finalLineWidth = naturalW;

    if (shouldJustify) {
      const wordWidths = words.map((w) => measure(w));
      const sumWords = wordWidths.reduce((acc, w) => acc + w, 0);
      const gap = Math.max(spaceW, (contentMaxWidth - sumWords) / (words.length - 1));
      let wx = padX;
      for (let wIdx = 0; wIdx < words.length; wIdx++) {
        measuredWords.push({ text: words[wIdx], x: wx, width: wordWidths[wIdx] });
        wx += wordWidths[wIdx] + gap;
      }
      lineX = padX;
      finalLineWidth = contentMaxWidth;
    } else {
      if (config.alignH === 'center') {
        lineX = safeW * 0.5 - naturalW * 0.5;
      } else if (config.alignH === 'right') {
        lineX = safeW - padX - naturalW;
      } else {
        lineX = padX;
      }
      let wx = lineX;
      for (let wIdx = 0; wIdx < words.length; wIdx++) {
        const ww = measure(words[wIdx]);
        measuredWords.push({ text: words[wIdx], x: wx, width: ww });
        wx += ww + spaceW;
      }
    }

    if (finalLineWidth > maxMeasuredLineW) maxMeasuredLineW = finalLineWidth;

    lines.push({
      text: lineText,
      x: lineX,
      y: cursorY,
      width: finalLineWidth,
      words: measuredWords,
      isLastInParagraph: raw.isLastInParagraph,
      isJustified: shouldJustify,
    });

    cursorY += lineHeightPx;
  }

  return {
    lines,
    boundsWidth: Math.ceil(maxMeasuredLineW + padX * 2),
    boundsHeight: Math.ceil(effectiveHeight),
    lineHeightPx,
    fontWeight,
    contentMaxWidth,
  };
}
