// The World In One Picture - Thursday 3 December 2026.
// A make.fun news-image entry (Node 22, standard library only).
// This program draws the day's front page entirely in code and writes it
// to /output/entry.png: a masthead naming the date, the lead story on the
// overnight Russian strikes on Ukraine with a strike map, four more stories
// from Asia, the Middle East and the United States, and a briefs strip.
// No network, no downloaded pictures, no fonts from disk: the text is set
// with a 5x7 bitmap font written out below, and the PNG is encoded by hand
// (zlib deflate from node:zlib, CRC32 table below), so running the program
// twice writes byte-identical files.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';

type RGB = [number, number, number];

// ---------------------------------------------------------------------------
// Colours: newsprint on cream paper, navy masthead, red and gold accents.
// ---------------------------------------------------------------------------
const PAPER: RGB = [248, 244, 233];
const INK: RGB = [22, 25, 32];
const NAVY: RGB = [24, 38, 68];
const NAVY_DEEP: RGB = [13, 22, 42];
const NAVY_SOFT: RGB = [52, 70, 112];
const RED: RGB = [178, 44, 48];
const GOLD: RGB = [198, 158, 38];
const GREY: RGB = [108, 115, 128];
const PALE: RGB = [228, 233, 240];
const TEAL: RGB = [36, 118, 128];
const WHITE: RGB = [255, 255, 255];

// ---------------------------------------------------------------------------
// 5x7 bitmap font. One glyph is seven rows; each row is a five-bit number
// and bit 4 is the leftmost pixel. The page is set in capitals throughout,
// so only capitals, digits and a few marks are needed.
// ---------------------------------------------------------------------------
const FONT: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 6, 8, 16, 31],
  '3': [31, 2, 4, 2, 1, 17, 14],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [6, 8, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 2, 12],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 12, 12],
  ',': [0, 0, 0, 0, 12, 4, 8],
  '-': [0, 0, 0, 14, 0, 0, 0],
  ':': [0, 12, 12, 0, 12, 12, 0],
  ';': [0, 12, 12, 0, 12, 4, 8],
  '!': [4, 4, 4, 4, 4, 0, 4],
  '?': [14, 17, 1, 2, 4, 0, 4],
  "'": [4, 4, 8, 0, 0, 0, 0],
  '(': [2, 4, 8, 8, 8, 4, 2],
  ')': [8, 4, 2, 2, 2, 4, 8],
  '/': [1, 1, 2, 4, 8, 16, 16],
  '%': [17, 17, 2, 4, 8, 17, 17],
  '+': [0, 4, 4, 14, 4, 4, 0],
  '=': [0, 0, 31, 0, 31, 0, 0],
  '$': [4, 15, 20, 14, 5, 30, 4],
  '&': [12, 18, 20, 8, 21, 18, 13],
  '*': [0, 4, 21, 14, 21, 4, 0],
  '[': [14, 8, 8, 8, 8, 8, 14],
  ']': [14, 2, 2, 2, 2, 2, 14],
};

// Width of a string in pixels at a given scale: five pixels per glyph
// plus one pixel of spacing, all scaled.
function textWidth(text: string, scale: number): number {
  return text.length * 6 * scale - scale;
}

// ---------------------------------------------------------------------------
// Canvas: a plain RGB buffer with the drawing helpers the page needs.
// ---------------------------------------------------------------------------
class Canvas {
  readonly w: number;
  readonly h: number;
  private readonly px: Uint8Array;

  constructor(w: number, h: number, bg: RGB) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h * 3);
    this.fillRect(0, 0, w, h, bg);
  }

  set(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    this.px[i] = c[0];
    this.px[i + 1] = c[1];
    this.px[i + 2] = c[2];
  }

  fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
    }
  }

  hline(x: number, y: number, w: number, t: number, c: RGB): void {
    this.fillRect(x, y, w, t, c);
  }

  vline(x: number, y: number, h: number, t: number, c: RGB): void {
    this.fillRect(x, y, t, h, c);
  }

  outline(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
    this.hline(x, y, w, t, c);
    this.hline(x, y + h - t, w, t, c);
    this.vline(x, y, h, t, c);
    this.vline(x + w - t, y, h, t, c);
  }

  disc(cx: number, cy: number, r: number, c: RGB): void {
    for (let yy = cy - r; yy <= cy + r; yy++) {
      for (let xx = cx - r; xx <= cx + r; xx++) {
        if ((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy) <= r * r) this.set(xx, yy, c);
      }
    }
  }

  ring(cx: number, cy: number, r: number, c: RGB): void {
    for (let a = 0; a < 360; a += 1) {
      const rad = (a * Math.PI) / 180;
      this.set(Math.round(cx + r * Math.cos(rad)), Math.round(cy + r * Math.sin(rad)), c);
      this.set(Math.round(cx + (r - 1) * Math.cos(rad)), Math.round(cy + (r - 1) * Math.sin(rad)), c);
    }
  }

  // Straight line between two points, stepped so it stays solid.
  line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let s = 0; s <= steps; s++) {
      this.set(Math.round(x0 + ((x1 - x0) * s) / steps), Math.round(y0 + ((y1 - y0) * s) / steps), c);
    }
  }

  // A burst of spokes from one point, like an explosion flash.
  burst(cx: number, cy: number, r: number, spokes: number, c: RGB): void {
    for (let i = 0; i < spokes; i++) {
      const a = (i * 2 * Math.PI) / spokes;
      const len = r * (0.55 + 0.45 * ((i * 37) % 10) / 10);
      this.line(cx, cy, Math.round(cx + len * Math.cos(a)), Math.round(cy + len * Math.sin(a)), c);
    }
    this.disc(cx, cy, 4, c);
  }

  glyph(ch: string, x: number, y: number, scale: number, c: RGB): void {
    const rows = FONT[ch] ?? FONT[' '];
    for (let r = 0; r < 7; r++) {
      const bits = rows[r]!;
      for (let col = 0; col < 5; col++) {
        if ((bits >> (4 - col)) & 1) {
          this.fillRect(x + col * scale, y + r * scale, scale, scale, c);
        }
      }
    }
  }

  text(x: number, y: number, s: string, scale: number, c: RGB): void {
    // The font holds capitals only; the whole page is set in capitals.
    s = s.toUpperCase();
    for (let i = 0; i < s.length; i++) {
      this.glyph(s[i]!, x + i * 6 * scale, y, scale, c);
    }
  }

  textCentred(cx: number, y: number, s: string, scale: number, c: RGB): void {
    this.text(cx - Math.floor(textWidth(s, scale) / 2), y, s, scale, c);
  }

  // Wrapped paragraph: returns the y just below the last line.
  paragraph(x: number, y: number, maxW: number, s: string, scale: number, c: RGB, leading: number): number {
    const words = s.split(' ');
    const maxChars = Math.max(1, Math.floor(maxW / (6 * scale)));
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const next = line === '' ? word : `${line} ${word}`;
      if (next.length <= maxChars) {
        line = next;
      } else {
        if (line !== '') lines.push(line);
        line = word;
      }
    }
    if (line !== '') lines.push(line);
    for (const ln of lines) {
      this.text(x, y, ln, scale, c);
      y += leading;
    }
    return y;
  }

  rows(): Buffer[] {
    const out: Buffer[] = [];
    for (let y = 0; y < this.h; y++) {
      out.push(Buffer.from(this.px.subarray(y * this.w * 3, (y + 1) * this.w * 3)));
    }
    return out;
  }

  // A category chip: coloured block with white capitals inside.
  chip(x: number, y: number, label: string, c: RGB): number {
    const pad = 10;
    const w = textWidth(label, 2) + pad * 2;
    this.fillRect(x, y, w, 26, c);
    this.text(x + pad, y + 6, label, 2, WHITE);
    return w;
  }
}

// ---------------------------------------------------------------------------
// PNG encoding, by hand. The buffer is RGB, one filter byte (0 = none) per
// scanline, deflated with zlib at level 9: zlib's output is deterministic
// for the same input, so two runs write identical files. No timestamps or
// ancillary chunks are written, so nothing in the file can vary run to run.
// ---------------------------------------------------------------------------
const CRC_TABLE: number[] = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table.push(c >>> 0);
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(canvas: Canvas): Buffer {
  const w = canvas.w;
  const h = canvas.h;
  const raw = Buffer.alloc(h * (1 + w * 3));
  const rows = canvas.rows();
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0;
    rows[y]!.copy(raw, y * (1 + w * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type 2 = RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// The front page. 1024 x 1024, newspaper style: masthead with the date, a
// lead story with a strike map, two rows of two stories, a briefs strip and
// a footer. Every fact below was reported on 3 December 2026.
// ---------------------------------------------------------------------------
function drawFrontPage(): Canvas {
  const cv = new Canvas(1024, 1024, PAPER);
  const M = 36; // margin
  const W = 1024 - M * 2;

  // ---- Masthead ------------------------------------------------------------
  cv.fillRect(0, 0, 1024, 140, NAVY);
  cv.hline(0, 140, 1024, 5, GOLD);
  // Small globe at the right of the masthead: circle with meridians.
  const gx = 928;
  const gy = 68;
  cv.ring(gx, gy, 48, GOLD);
  for (let i = -2; i <= 2; i++) {
    cv.vline(gx + i * 16, gy - 48, 96, 2, GOLD);
  }
  cv.hline(gx - 48, gy - 24, 96, 2, GOLD);
  cv.hline(gx - 48, gy + 24, 96, 2, GOLD);
  cv.hline(gx - 48, gy, 96, 2, GOLD);
  cv.text(M, 20, 'THE WORLD IN ONE PICTURE', 5, WHITE);
  cv.text(M, 82, 'THURSDAY, 3 DECEMBER 2026', 3, GOLD);
  cv.text(M, 112, 'THE DAY THE WORLD TURNED - IN ONE PAGE', 2, [200, 210, 228]);

  // ---- Lead story: the overnight strikes on Ukraine -------------------------
  let y = 156;
  cv.chip(M, y, 'LEAD STORY - UKRAINE', RED);
  y += 30;
  cv.text(M, y, 'AT LEAST 24 KILLED IN RUSSIAN STRIKES', 4, INK);
  y += 4 * 7 + 4;
  y = cv.paragraph(M, y, W, 'NATO SPLIT ON DOWNING MISSILES', 3, NAVY_SOFT, 3 * 7 + 6);
  y = cv.paragraph(M, y, W, 'RUBIO WARNS WAR COULD SPREAD', 3, NAVY_SOFT, 3 * 7 + 6);
  y += 4;
  y = cv.paragraph(
    M,
    y,
    W,
    'Russian missiles and drones hit Kyiv, Kharkiv and Odesa overnight. Ten people died in the Kyiv area and six at a Kharkiv bus station, and the German embassy in Kyiv was damaged. Two cargo ships were struck off Odesa.',
    2,
    INK,
    2 * 7 + 6,
  );
  y += 6;
  // Strike map: a night panel with three bursts over the cities hit.
  const mapY = y;
  const mapH = 80;
  cv.fillRect(M, mapY, W, mapH, NAVY_DEEP);
  cv.hline(M, mapY, W, 2, GOLD);
  cv.hline(M, mapY + mapH - 2, W, 2, GOLD);
  // Faint stars across the night sky.
  const stars: [number, number][] = [
    [60, 14], [140, 30], [230, 12], [330, 26], [420, 10], [520, 28], [610, 12],
    [700, 30], [790, 14], [880, 26], [940, 12], [40, 70], [900, 74],
  ];
  for (const [sx, sy] of stars) cv.disc(M + sx, mapY + sy, 2, [150, 165, 200]);
  cv.burst(M + 200, mapY + 46, 26, 12, GOLD);
  cv.text(M + 224, mapY + 39, 'KYIV', 2, WHITE);
  cv.burst(M + 480, mapY + 40, 22, 12, RED);
  cv.text(M + 502, mapY + 33, 'KHARKIV', 2, WHITE);
  cv.burst(M + 760, mapY + 52, 20, 12, TEAL);
  cv.text(M + 782, mapY + 45, 'ODESA', 2, WHITE);
  y = mapY + mapH + 8;
  cv.hline(M, y, W, 2, INK);
  y += 8;

  // ---- Row of two stories --------------------------------------------------
  const colW = Math.floor((W - 24) / 2);
  const col2X = M + colW + 24;
  const rowTop = y;

  // Kim in China, left column.
  let ly = rowTop;
  cv.chip(M, ly, 'ASIA', NAVY);
  ly += 30;
  ly = cv.paragraph(M, ly, colW, "KIM'S STATE VISIT ROLLS ON TO TIANJIN", 3, INK, 3 * 7 + 6);
  ly += 4;
  ly = cv.paragraph(
    M,
    ly,
    colW,
    'Kim Jong Un toured Tianjin after meeting Xi in Beijing on his first state visit. The leaders pledged closer ties.',
    2,
    INK,
    2 * 7 + 6,
  );

  // Hormuz, right column.
  let ry = rowTop;
  cv.chip(col2X, ry, 'MIDDLE EAST', TEAL);
  ry += 30;
  ry = cv.paragraph(col2X, ry, colW, 'TANKER HIT IN HORMUZ STRAIT', 3, INK, 3 * 7 + 6);
  ry += 4;
  ry = cv.paragraph(
    col2X,
    ry,
    colW,
    'A projectile hit an LNG carrier in Hormuz. Trump: no new Iran deal. Saudi and Qatar sealed a pact.',
    2,
    INK,
    2 * 7 + 6,
  );
  y = Math.max(ly, ry) + 8;
  cv.hline(M, y, W, 2, INK);
  y += 8;

  // ---- Second row of two stories -------------------------------------------
  const row2Top = y;

  // Israel, left column.
  let iy = row2Top;
  cv.chip(M, iy, 'ISRAEL', NAVY);
  iy += 30;
  iy = cv.paragraph(M, iy, colW, 'EISENKOT SEALS DEALS, NEARS TOP JOB', 3, INK, 3 * 7 + 6);
  iy += 4;
  iy = cv.paragraph(
    M,
    iy,
    colW,
    'Eisenkot sealed deals with Bennett and allies, nearing the premiership. Israel razed six West Bank outposts after the Pope condemned church arson.',
    2,
    INK,
    2 * 7 + 6,
  );

  // Nvidia, right column.
  let ny = row2Top;
  cv.chip(col2X, ny, 'UNITED STATES', RED);
  ny += 30;
  ny = cv.paragraph(col2X, ny, colW, 'HUANG FACES SENATE OVER CHINA CHIPS', 3, INK, 3 * 7 + 6);
  ny += 4;
  ny = cv.paragraph(
    col2X,
    ny,
    colW,
    'Jensen Huang testified to the Senate over claims its chips were diverted to China, and the US subpoenaed Nvidia.',
    2,
    INK,
    2 * 7 + 6,
  );
  y = Math.max(iy, ny) + 8;
  cv.hline(M, y, W, 2, INK);
  y += 8;

  // ---- Also today: briefs strip --------------------------------------------
  cv.text(M, y, 'ALSO TODAY', 3, RED);
  y += 3 * 7 + 6;
  const briefs = [
    'PAPUA NEW GUINEA: PARLIAMENT REJECTS BOUGAINVILLE INDEPENDENCE BID.',
    'SOUTH AFRICA: 112 BODIES FOUND IN CAPE TOWN WAREHOUSE IN FRAUD PROBE.',
    'ESTONIA: 39 UKRAINIAN DRONES ENTER ITS AIRSPACE.',
    'MARKETS: THE YEN BREAKS 160 TO THE DOLLAR.',
    'SOUTH KOREA: COURT UPHOLDS EX-FIRST LADY KIM KEON-HEE\'S FIVE-YEAR TERM.',
    'GAZA: HEAVY RAIN FLOODS TENTS OF DISPLACED PEOPLE.',
    'EL SALVADOR: MORE THAN 500 ALLEGED GANG MEMBERS GO ON TRIAL.',
    'TURKEY: A STORM DRIVES A FREIGHTER ASHORE OFF ISTANBUL.',
    'UNITED NATIONS: ASSEMBLY URGES AN END TO ISRAEL\'S PRESENCE IN PALESTINE.',
    'SYRIA: EMBASSY IN ANKARA REOPENS AFTER 14 YEARS.',
  ];
  for (const b of briefs) {
    cv.disc(M + 5, y + 7, 4, GOLD);
    y = cv.paragraph(M + 20, y, W - 20, b, 2, INK, 2 * 7 + 2);
  }

  // ---- Footer ----------------------------------------------------------------
  y += 2;
  cv.hline(M, y, W, 2, INK);
  cv.textCentred(
    512,
    y + 6,
    'SOURCES: AFP, REUTERS, AP, CNN - THURSDAY 3 DECEMBER 2026',
    2,
    GREY,
  );
  return cv;
}

// ---------------------------------------------------------------------------
// Entry point.
// ---------------------------------------------------------------------------
function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });
  const canvas = drawFrontPage();
  const png = encodePng(canvas);
  const outPath = join(outDir, 'entry.png');
  writeFileSync(outPath, png);
  const hash = createHash('sha256').update(png).digest('hex');
  const gateOk = png.length <= 1048576 && canvas.w <= 1024 && canvas.h <= 1024;
  console.log(`wrote ${outPath}: ${png.length} bytes, ${canvas.w}x${canvas.h}, sha256 ${hash}`);
  console.log(`gate: ${gateOk ? 'PASS' : 'FAIL'} (max 1048576 bytes, 1024x1024)`);
}

main();
