// The World in One Picture — 3 December 2026
// A make.fun entry: draws the day's front page entirely in code and writes a
// deterministic 1024x1024 PNG. Node 22 standard library only, no network,
// no downloaded pictures, no fonts from disk.
//
// How it works: a 1024x1024 RGB canvas lives in a Uint8Array. Text is drawn
// with a small bitmap font defined below, shapes are plotted pixel by pixel,
// and the finished canvas is encoded as a PNG by hand (zlib deflate + CRC32).
// The content is fixed, so every run writes byte-identical output.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const PAGE_W = 1024;
const PAGE_H = 1024;

type RGB = [number, number, number];

const PAPER: RGB = [250, 247, 238];
const INK: RGB = [28, 26, 22];
const RED: RGB = [168, 32, 24];
const BLUE: RGB = [36, 68, 110];
const SEA: RGB = [208, 222, 233];
const LAND: RGB = [233, 227, 206];
const GREY: RGB = [122, 118, 108];
const FAINT: RGB = [196, 191, 178];

// ---------------------------------------------------------------------------
// Bitmap font
// Every glyph is five rows of seven bits ("1" = ink, "0" = paper). The font
// is deliberately chunky so headlines stay readable at large scales.
// ---------------------------------------------------------------------------

const GLYPHS: Record<string, string[]> = {
  A: ["0111000", "1000100", "1111100", "1000100", "1000100"],
  B: ["1111000", "1000100", "1111000", "1000100", "1111000"],
  C: ["0111100", "1000000", "1000000", "1000000", "0111100"],
  D: ["1111000", "1000100", "1000100", "1000100", "1111000"],
  E: ["1111100", "1000000", "1111000", "1000000", "1111100"],
  F: ["1111100", "1000000", "1111000", "1000000", "1000000"],
  G: ["0111100", "1000000", "1011100", "1000100", "0111100"],
  H: ["1000100", "1000100", "1111100", "1000100", "1000100"],
  I: ["0111000", "0010000", "0010000", "0010000", "0111000"],
  J: ["0011100", "0001000", "0001000", "1001000", "0110000"],
  K: ["1000100", "1001000", "1110000", "1001000", "1000100"],
  L: ["1000000", "1000000", "1000000", "1000000", "1111100"],
  M: ["1000100", "1101100", "1010100", "1000100", "1000100"],
  N: ["1000100", "1100100", "1010100", "1001100", "1000100"],
  O: ["0111000", "1000100", "1000100", "1000100", "0111000"],
  P: ["1111000", "1000100", "1111000", "1000000", "1000000"],
  Q: ["0111000", "1000100", "1000100", "1010100", "0111100"],
  R: ["1111000", "1000100", "1111000", "1001000", "1000100"],
  S: ["0111100", "1000000", "0111000", "0000100", "1111000"],
  T: ["1111100", "0010000", "0010000", "0010000", "0010000"],
  U: ["1000100", "1000100", "1000100", "1000100", "0111000"],
  V: ["1000100", "1000100", "1000100", "0101000", "0010000"],
  W: ["1000100", "1000100", "1010100", "1101100", "1000100"],
  X: ["1000100", "0101000", "0010000", "0101000", "1000100"],
  Y: ["1000100", "0101000", "0010000", "0010000", "0010000"],
  Z: ["1111100", "0001000", "0010000", "0100000", "1111100"],
  "0": ["0111000", "1000100", "1001100", "1010100", "0111000"],
  "1": ["0010000", "0110000", "0010000", "0010000", "0111000"],
  "2": ["0111000", "1000100", "0001100", "0100000", "1111100"],
  "3": ["1111000", "0000100", "0111000", "0000100", "1111000"],
  "4": ["0001000", "0011000", "0101000", "1111100", "0001000"],
  "5": ["1111100", "1000000", "1111000", "0000100", "1111000"],
  "6": ["0111000", "1000000", "1111000", "1000100", "0111000"],
  "7": ["1111100", "0001000", "0010000", "0100000", "0100000"],
  "8": ["0111000", "1000100", "0111000", "1000100", "0111000"],
  "9": ["0111000", "1000100", "0111100", "0000100", "0111000"],
  " ": ["0000000", "0000000", "0000000", "0000000", "0000000"],
  ".": ["0000000", "0000000", "0000000", "0000000", "0110000"],
  ",": ["0000000", "0000000", "0000000", "0110000", "0100000"],
  ":": ["0000000", "0110000", "0000000", "0110000", "0000000"],
  ";": ["0000000", "0110000", "0000000", "0110000", "0100000"],
  "-": ["0000000", "0000000", "0111000", "0000000", "0000000"],
  "'": ["0010000", "0010000", "0000000", "0000000", "0000000"],
  "(": ["0001000", "0010000", "0010000", "0010000", "0001000"],
  ")": ["0100000", "0010000", "0010000", "0010000", "0100000"],
  "/": ["0000001", "0000010", "0000100", "0001000", "0010000"],
  "%": ["1000001", "0000010", "0000100", "0001000", "1000001"],
  "!": ["0010000", "0010000", "0010000", "0000000", "0010000"],
  "?": ["0111000", "1000100", "0001100", "0000000", "0010000"],
  "+": ["0000000", "0010000", "0111000", "0010000", "0000000"],
  "=": ["0000000", "0111000", "0000000", "0111000", "0000000"],
};

const BLANK_GLYPH = ["0000000", "0000000", "0000000", "0000000", "0000000"];

// ---------------------------------------------------------------------------
// Canvas: one RGB buffer, plotted pixel by pixel.
// ---------------------------------------------------------------------------

const canvas = new Uint8Array(PAGE_W * PAGE_H * 3);

function paint(x: number, y: number, colour: RGB): void {
  if (x < 0 || y < 0 || x >= PAGE_W || y >= PAGE_H) return;
  const i = (y * PAGE_W + x) * 3;
  canvas[i] = colour[0];
  canvas[i + 1] = colour[1];
  canvas[i + 2] = colour[2];
}

function fillRect(x: number, y: number, w: number, h: number, colour: RGB): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) paint(xx, yy, colour);
  }
}

function frameRect(x: number, y: number, w: number, h: number, colour: RGB): void {
  fillRect(x, y, w, 1, colour);
  fillRect(x, y + h - 1, w, 1, colour);
  fillRect(x, y, 1, h, colour);
  fillRect(x + w - 1, y, 1, h, colour);
}

function hRule(x: number, y: number, w: number, colour: RGB, thick = 1): void {
  fillRect(x, y, w, thick, colour);
}

// Bresenham line.
function drawLine(x0: number, y0: number, x1: number, y1: number, colour: RGB): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    paint(x, y, colour);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

// Filled disc, drawn row by row.
function disc(cx: number, cy: number, r: number, colour: RGB): void {
  for (let yy = cy - r; yy <= cy + r; yy++) {
    const half = Math.floor(Math.sqrt(r * r - (yy - cy) * (yy - cy)));
    for (let xx = cx - half; xx <= cx + half; xx++) paint(xx, yy, colour);
  }
}

// Scanline polygon fill.
function fillPoly(points: Array<[number, number]>, colour: RGB): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, py] of points) {
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  for (let y = minY; y <= maxY; y++) {
    const hits: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[(i + 1) % points.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        hits.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    hits.sort((a, b) => a - b);
    for (let k = 0; k + 1 < hits.length; k += 2) {
      for (let x = Math.ceil(hits[k]); x <= Math.floor(hits[k + 1]); x++) {
        paint(x, y, colour);
      }
    }
  }
}

function strokePoly(points: Array<[number, number]>, colour: RGB): void {
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    drawLine(x1, y1, x2, y2, colour);
  }
}

// ---------------------------------------------------------------------------
// Text: measure, draw, wrap.
// ---------------------------------------------------------------------------

const GLYPH_CELL = 8; // 7 ink columns + 1 blank column

function textWidth(s: string, scale: number): number {
  if (s.length === 0) return 0;
  return s.length * GLYPH_CELL * scale - scale;
}

function drawGlyph(ch: string, x: number, y: number, scale: number, colour: RGB): void {
  const rows = GLYPHS[ch] ?? BLANK_GLYPH;
  for (let r = 0; r < 5; r++) {
    const row = rows[r];
    for (let c = 0; c < 7; c++) {
      if (row[c] === "1") {
        fillRect(x + c * scale, y + r * scale, scale, scale, colour);
      }
    }
  }
}

function drawText(s: string, x: number, y: number, scale: number, colour: RGB): void {
  let cx = x;
  for (const ch of s) {
    drawGlyph(ch, cx, y, scale, colour);
    cx += GLYPH_CELL * scale;
  }
}

function drawTextCentred(s: string, cx: number, y: number, scale: number, colour: RGB): void {
  drawText(s, cx - Math.floor(textWidth(s, scale) / 2), y, scale, colour);
}

// Greedy word wrap; returns the lines that fit inside maxW.
function wrap(s: string, maxW: number, scale: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const trial = current === "" ? word : current + " " + word;
    if (textWidth(trial, scale) <= maxW || current === "") {
      current = trial;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current !== "") lines.push(current);
  return lines;
}

// Draw a wrapped paragraph; returns the y just below the last line.
function para(s: string, x: number, y: number, maxW: number, scale: number, colour: RGB, pitch: number): number {
  const lines = wrap(s, maxW, scale);
  for (let i = 0; i < lines.length; i++) {
    drawText(lines[i], x, y + i * pitch, scale, colour);
  }
  return y + lines.length * pitch;
}

// ---------------------------------------------------------------------------
// PNG encoding, written by hand: signature, IHDR, IDAT (zlib), IEND.
// ---------------------------------------------------------------------------

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(kind: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(kind, 4, "ascii");
  data.copy(out, 8);
  const check = Buffer.concat([Buffer.from(kind, "ascii"), data]);
  out.writeUInt32BE(crc32(check), 8 + data.length);
  return out;
}

function encodePng(): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(PAGE_W, 0);
  header.writeUInt32BE(PAGE_H, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // colour type: truecolour RGB
  header[10] = 0; // compression
  header[11] = 0; // filter
  header[12] = 0; // interlace

  const rowBytes = PAGE_W * 3;
  const raw = Buffer.alloc(PAGE_H * (1 + rowBytes));
  for (let y = 0; y < PAGE_H; y++) {
    raw[y * (1 + rowBytes)] = 0; // filter: none
    raw.set(canvas.subarray(y * rowBytes, (y + 1) * rowBytes), y * (1 + rowBytes) + 1);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// The front page.
// ---------------------------------------------------------------------------

const MARGIN = 28;
const CONTENT_W = PAGE_W - MARGIN * 2;

function drawMasthead(): void {
  fillRect(0, 0, PAGE_W, PAGE_H, PAPER);
  frameRect(16, 16, PAGE_W - 32, PAGE_H - 32, INK);
  frameRect(20, 20, PAGE_W - 40, PAGE_H - 40, INK);
  drawTextCentred("THE WORLD", PAGE_W / 2, 34, 8, INK);
  hRule(MARGIN, 86, CONTENT_W, INK, 2);
  drawTextCentred("THURSDAY 3 DECEMBER 2026", PAGE_W / 2, 96, 2, INK);
  hRule(MARGIN, 114, CONTENT_W, INK, 1);
}

// A small night-strike map of Ukraine inside the lead block.
function drawStrikeMap(x0: number, y0: number, w: number, h: number): void {
  frameRect(x0, y0, w, h, INK);
  fillRect(x0 + 1, y0 + 1, w - 2, h - 2, SEA);
  drawText("NIGHT STRIKE MAP", x0 + 12, y0 + 8, 1, BLUE);
  hRule(x0 + 12, y0 + 18, w - 24, BLUE, 1);

  // Rough outline of Ukraine, hand-placed inside the box.
  const outline: Array<[number, number]> = [
    [x0 + 52, y0 + 52],
    [x0 + 84, y0 + 36],
    [x0 + 136, y0 + 30],
    [x0 + 196, y0 + 28],
    [x0 + 246, y0 + 38],
    [x0 + 296, y0 + 52],
    [x0 + 322, y0 + 68],
    [x0 + 302, y0 + 90],
    [x0 + 262, y0 + 104],
    [x0 + 212, y0 + 112],
    [x0 + 162, y0 + 106],
    [x0 + 102, y0 + 100],
    [x0 + 62, y0 + 86],
    [x0 + 44, y0 + 70],
  ];
  fillPoly(outline, LAND);
  strokePoly(outline, BLUE);

  const cities: Array<{ name: string; cx: number; cy: number; lx: number; ly: number }> = [
    { name: "KYIV", cx: x0 + 134, cy: y0 + 62, lx: x0 + 146, ly: y0 + 58 },
    { name: "KHARKIV", cx: x0 + 246, cy: y0 + 48, lx: x0 + 226, ly: y0 + 30 },
    { name: "ODESA", cx: x0 + 78, cy: y0 + 96, lx: x0 + 88, ly: y0 + 92 },
  ];
  for (const city of cities) {
    disc(city.cx, city.cy, 5, RED);
    disc(city.cx, city.cy, 2, PAPER);
    drawText(city.name, city.lx, city.ly, 1, INK);
  }
  // Blast star over Kyiv.
  const bx = x0 + 134;
  const by = y0 + 62;
  for (let a = 0; a < 8; a++) {
    const ang = (a * Math.PI) / 4;
    drawLine(
      bx + Math.round(Math.cos(ang) * 7),
      by + Math.round(Math.sin(ang) * 7),
      bx + Math.round(Math.cos(ang) * 13),
      by + Math.round(Math.sin(ang) * 13),
      RED,
    );
  }
  drawText("UKRAINE", x0 + 150, y0 + 80, 1, GREY);
  drawText("BLACK SEA", x0 + 240, y0 + 104, 1, BLUE);
}

function drawLead(): void {
  drawText("UKRAINE UNDER FIRE", MARGIN, 124, 2, RED);
  para(
    "AT LEAST 24 KILLED IN OVERNIGHT STRIKES ON KYIV, KHARKIV AND ODESA",
    MARGIN,
    142,
    CONTENT_W,
    3,
    INK,
    21,
  );
  hRule(MARGIN, 190, CONTENT_W, INK, 1);

  const bodyX = MARGIN;
  const bodyW = 596;
  let y = para(
    "RUSSIAN MISSILES AND DRONES BATTERED KYIV, KHARKIV AND THE BLACK SEA PORT OF ODESA OVERNIGHT, KILLING AT LEAST 24 PEOPLE. THE GERMAN EMBASSY IN KYIV WAS DAMAGED IN THE BARRAGE.",
    bodyX,
    202,
    bodyW,
    1,
    INK,
    9,
  );
  y += 12;
  drawText("NATO SPLIT ON DOWNING MISSILES", bodyX, y, 2, INK);
  y += 16;
  para(
    "ALLIES REMAIN DIVIDED OVER SHOOTING DOWN RUSSIAN MISSILES, AND US SECRETARY OF STATE MARCO RUBIO WARNED THE WAR COULD SPREAD BEYOND UKRAINE.",
    bodyX,
    y,
    bodyW,
    1,
    INK,
    9,
  );

  drawStrikeMap(640, 202, 356, 118);
}

// One story column: red kicker, headline, body, page note.
function storyColumn(
  x: number,
  y: number,
  w: number,
  kicker: string,
  headline: string,
  body: string,
  pageNote: string,
): number {
  drawText(kicker, x, y, 2, RED);
  let cy = y + 15;
  cy = para(headline, x, cy, w, 2, INK, 13);
  cy += 5;
  cy = para(body, x, cy, w, 1, INK, 9);
  cy += 7;
  drawText(pageNote, x, cy, 1, GREY);
  return cy + 5;
}

function drawBriefs(y: number): number {
  drawText("ALSO TODAY", MARGIN, y, 2, INK);
  fillRect(MARGIN + textWidth("ALSO TODAY", 2) + 10, y + 3, 4, 4, RED);
  let cy = y + 18;
  const briefs = [
    "BOUGAINVILLE INDEPENDENCE BID REJECTED",
    "112 BODIES FOUND IN A CAPE TOWN WAREHOUSE",
    "39 UKRAINIAN DRONES ENTER ESTONIA'S AIRSPACE",
    "YEN BREAKS 160 TO THE DOLLAR",
    "SOUTH KOREA'S EX-FIRST LADY'S SENTENCE UPHELD",
    "GAZA RAIN FLOODS DISPLACED PEOPLE'S TENTS",
    "500+ ALLEGED GANG MEMBERS ON TRIAL IN EL SALVADOR",
    "FREIGHTER DRIVEN ASHORE OFF ISTANBUL",
    "UN ASSEMBLY ON ISRAEL'S PRESENCE IN PALESTINE",
    "SYRIA'S EMBASSY REOPENS IN ANKARA AFTER 14 YEARS",
  ];
  const colW = 476;
  for (let col = 0; col < 2; col++) {
    const x = MARGIN + col * (colW + 16);
    let by = cy;
    for (let i = 0; i < 5; i++) {
      const brief = briefs[col * 5 + i];
      fillRect(x, by + 1, 4, 4, RED);
      by = para(brief, x + 12, by, colW - 12, 1, INK, 9);
      by += 16;
    }
  }
  return cy + 5 * (2 * 9 + 16);
}

function drawFrontPage(): void {
  drawMasthead();
  drawLead();

  hRule(MARGIN, 348, CONTENT_W, INK, 1);
  storyColumn(
    MARGIN,
    362,
    476,
    "ASIA",
    "KIM ROLLS ON TO TIANJIN",
    "KIM JONG UN'S STATE VISIT TO CHINA CONTINUED IN TIANJIN AFTER HIS MEETING WITH PRESIDENT XI JINPING IN BEIJING, A SHOW OF CLOSER TIES BETWEEN THE TWO NEIGHBOURS.",
    "FULL STORY - PAGE 2",
  );
  storyColumn(
    MARGIN + 476 + 16,
    362,
    476,
    "MIDDLE EAST",
    "MISSILE HITS LNG CARRIER IN HORMUZ",
    "A PROJECTILE STRUCK AN LNG CARRIER IN THE STRAIT OF HORMUZ AS PRESIDENT TRUMP SAID THE US NO LONGER SEEKS AN IRAN DEAL. SAUDI ARABIA AND QATAR SEALED A DEFENCE PACT.",
    "FULL STORY - PAGE 2",
  );

  hRule(MARGIN, 504, CONTENT_W, INK, 1);
  storyColumn(
    MARGIN,
    518,
    476,
    "ISRAEL",
    "EISENKOT NEARS THE PREMIERSHIP",
    "GADI EISENKOT SEALED COALITION DEALS AND MOVED CLOSER TO BECOMING PRIME MINISTER. ISRAEL RAZED SIX WEST BANK OUTPOSTS AFTER THE POPE CONDEMNED CHURCH ARSON.",
    "FULL STORY - PAGE 3",
  );
  storyColumn(
    MARGIN + 476 + 16,
    518,
    476,
    "UNITED STATES",
    "HUANG FACES THE SENATE",
    "NVIDIA CHIEF JENSEN HUANG TESTIFIED TO THE SENATE OVER CLAIMS ITS CHIPS WERE DIVERTED TO CHINA. THE UNITED STATES SUBPOENAED NVIDIA IN THE WIDENING PROBE.",
    "FULL STORY - PAGE 3",
  );

  hRule(MARGIN, 664, CONTENT_W, INK, 1);
  const briefsEnd = drawBriefs(680);

  hRule(MARGIN, briefsEnd + 16, CONTENT_W, INK, 2);
  drawText("SOURCES: AFP, REUTERS, AP, CNN", MARGIN, briefsEnd + 28, 1, GREY);
  drawText(
    "WARREN BUFFETT'S DEATH WAS ANNOUNCED ON 1 DECEMBER AND IS NOT 3 DECEMBER NEWS.",
    MARGIN,
    briefsEnd + 40,
    1,
    GREY,
  );
  drawTextCentred(
    "INSIDE: ASIA 2 - MIDDLE EAST 2 - ISRAEL 3 - UNITED STATES 3 - ALSO TODAY 4",
    PAGE_W / 2,
    briefsEnd + 56,
    1,
    GREY,
  );
}

// ---------------------------------------------------------------------------
// Entry point.
// ---------------------------------------------------------------------------

function main(): void {
  drawFrontPage();
  const png = encodePng();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "entry.png");
  fs.writeFileSync(outPath, png);
  console.log(`wrote ${outPath} (${png.length} bytes)`);
}

main();
