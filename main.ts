import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;
const pixels = new Uint8Array(W * H * 3);

type Color = [number, number, number];

const CREAM: Color = [247, 240, 220];
const PAPER: Color = [255, 252, 242];
const NAVY: Color = [15, 35, 64];
const NAVY2: Color = [24, 54, 96];
const RED: Color = [193, 39, 45];
const INK: Color = [32, 34, 38];
const GRAY: Color = [92, 96, 104];
const LIGHT: Color = [226, 220, 202];
const ORANGE: Color = [232, 116, 28];
const YELLOW: Color = [245, 197, 66];
const GOLD: Color = [212, 160, 32];
const BLUE: Color = [52, 120, 180];
const SKY: Color = [176, 208, 232];
const BROWN: Color = [122, 84, 52];
const GREEN: Color = [70, 130, 84];
const WHITE: Color = [255, 255, 255];
const BLACK: Color = [18, 18, 20];
const SMOKE: Color = [150, 150, 150];

function setPx(x: number, y: number, c: Color): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) * 3;
  pixels[i] = c[0];
  pixels[i + 1] = c[1];
  pixels[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: Color): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.floor(x + w));
  const y1 = Math.min(H, Math.floor(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) setPx(xx, yy, c);
  }
}

function strokeRect(x: number, y: number, w: number, h: number, t: number, c: Color): void {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}

function fillCircle(cx: number, cy: number, r: number, c: Color): void {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) setPx(x, y, c);
    }
  }
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: Color): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) setPx(x, y, c);
    }
  }
}

function thickLine(x0: number, y0: number, x1: number, y1: number, t: number, c: Color): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy)));
  const r = Math.max(1, t / 2);
  for (let i = 0; i <= steps; i++) {
    const x = x0 + (dx * i) / steps;
    const y = y0 + (dy * i) / steps;
    fillCircle(x, y, r, c);
  }
}

function fillTri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: Color): void {
  const minX = Math.floor(Math.min(x0, x1, x2));
  const maxX = Math.ceil(Math.max(x0, x1, x2));
  const minY = Math.floor(Math.min(y0, y1, y2));
  const maxY = Math.ceil(Math.max(y0, y1, y2));
  const den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  if (den === 0) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const a = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / den;
      const b = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / den;
      const cc = 1 - a - b;
      if (a >= 0 && b >= 0 && cc >= 0) setPx(x, y, c);
    }
  }
}

function fillPoly(pts: Array<[number, number]>, c: Color): void {
  if (pts.length < 3) return;
  for (let i = 1; i + 1 < pts.length; i++) {
    fillTri(pts[0][0], pts[0][1], pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], c);
  }
}

const FONT: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "##..#", "#.#.#", "#..##", "#..##", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", ".#.#.", "..#..", "..#..", "..#..", ".#.#.", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#..##", "#.#.#", "##..#", "#...#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", "#####"],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ";": [".....", ".##..", ".##..", ".....", ".##..", ".##..", ".#..."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
  ",": [".....", ".....", ".....", ".....", ".##..", ".##..", ".#..."],
  "/": ["....#", "....#", "...#.", "..#..", ".#...", "#....", "#...."],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
};

function textWidth(text: string, scale: number): number {
  if (text.length === 0) return 0;
  return text.length * 6 * scale - scale;
}

function drawText(text: string, x: number, y: number, scale: number, c: Color): void {
  const up = text.toUpperCase();
  for (let i = 0; i < up.length; i++) {
    const glyph = FONT[up[i]] || FONT["?"];
    const gx = x + i * 6 * scale;
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row][col] === "#") {
          fillRect(gx + col * scale, y + row * scale, scale, scale, c);
        }
      }
    }
  }
}

function drawTextCentered(text: string, cx: number, y: number, scale: number, c: Color): void {
  drawText(text, Math.round(cx - textWidth(text, scale) / 2), y, scale, c);
}

function wrapText(text: string, scale: number, maxWidth: number): string[] {
  const words = text.toUpperCase().split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const trial = line === "" ? word : line + " " + word;
    if (textWidth(trial, scale) <= maxWidth || line === "") {
      line = trial;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line !== "") lines.push(line);
  return lines;
}

function drawWrapped(text: string, x: number, y: number, scale: number, maxWidth: number, c: Color, lineGap: number): number {
  const lines = wrapText(text, scale, maxWidth);
  for (let i = 0; i < lines.length; i++) {
    drawText(lines[i], x, y + i * (7 * scale + lineGap), scale, c);
  }
  return y + lines.length * (7 * scale + lineGap);
}

function iconTunnel(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY);
  fillTri(x, y + h, x + 90, y + 8, x + 180, y + h, GREEN);
  fillTri(x + w - 180, y + h, x + w - 90, y + 8, x + w, y + h, GREEN);
  fillCircle(x + w / 2, y + 58, 58, GRAY);
  fillRect(x + w / 2 - 58, y + 58, 116, h - 58, GRAY);
  fillCircle(x + w / 2, y + 62, 44, BLACK);
  fillRect(x + w / 2 - 44, y + 62, 88, h - 62, BLACK);
  fillRect(x + w / 2 - 70, y + h - 12, 140, 12, [60, 60, 66]);
  fillRect(x + w / 2 - 62, y + h - 46, 78, 32, BLUE);
  fillRect(x + w / 2 + 16, y + h - 38, 38, 24, NAVY2);
  fillRect(x + w / 2 + 40, y + h - 34, 10, 10, SKY);
  fillCircle(x + w / 2 - 44, y + h - 12, 10, BLACK);
  fillCircle(x + w / 2 - 44, y + h - 12, 4, SMOKE);
  fillCircle(x + w / 2 + 34, y + h - 12, 10, BLACK);
  fillCircle(x + w / 2 + 34, y + h - 12, 4, SMOKE);
  fillTri(x + w / 2 - 34, y + h - 46, x + w / 2 - 18, y + h - 84, x + w / 2 - 2, y + h - 46, ORANGE);
  fillTri(x + w / 2 - 26, y + h - 46, x + w / 2 - 16, y + h - 68, x + w / 2 - 6, y + h - 46, YELLOW);
  fillTri(x + w / 2 - 2, y + h - 46, x + w / 2 + 8, y + h - 72, x + w / 2 + 20, y + h - 46, ORANGE);
  fillCircle(x + w / 2 - 6, y + 28, 14, SMOKE);
  fillCircle(x + w / 2 + 16, y + 18, 18, SMOKE);
  fillCircle(x + w / 2 + 40, y + 24, 12, SMOKE);
}

function iconCourthouse(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [214, 220, 228]);
  const cx = x + w / 2;
  fillTri(cx - 150, y + 28, cx + 150, y + 28, cx, y + 4, NAVY);
  fillRect(cx - 150, y + 28, 300, 9, NAVY);
  for (let i = 0; i < 5; i++) {
    const colX = cx - 128 + i * 56;
    fillRect(colX, y + 40, 18, 42, WHITE);
    strokeRect(colX, y + 40, 18, 42, 2, GRAY);
  }
  fillRect(cx - 150, y + 82, 300, 9, NAVY);
  fillRect(cx - 165, y + 91, 330, 8, GRAY);
  fillEllipse(cx + 104, y + 86, 32, 6, BROWN);
  thickLine(cx + 94, y + 72, cx + 142, y + 88, 8, BROWN);
  fillRect(cx + 64, y + 60, 50, 18, BROWN);
  fillRect(cx + 64, y + 60, 9, 18, GOLD);
  fillRect(cx + 105, y + 60, 9, 18, GOLD);
}

function iconMine(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [238, 222, 190]);
  fillTri(x, y + h, x + 110, y + 30, x + 220, y + h, [160, 140, 120]);
  fillTri(x + w - 230, y + h, x + w - 110, y + 22, x + w, y + h, [140, 122, 104]);
  const cx = x + w / 2;
  thickLine(cx - 62, y + h - 8, cx, y + 18, 7, BLACK);
  thickLine(cx + 62, y + h - 8, cx, y + 18, 7, BLACK);
  thickLine(cx - 44, y + 78, cx + 44, y + 78, 5, BLACK);
  thickLine(cx - 30, y + 50, cx + 30, y + 50, 5, BLACK);
  fillCircle(cx, y + 24, 13, BLACK);
  fillCircle(cx, y + 24, 6, PAPER);
  thickLine(cx, y + 37, cx, y + 74, 3, BLACK);
  fillRect(cx - 14, y + 74, 28, 18, BROWN);
  fillPoly([[cx - 88, y + h - 18], [cx - 68, y + h - 34], [cx - 44, y + h - 30], [cx - 36, y + h - 12], [cx - 58, y + h - 4]], GOLD);
  fillCircle(cx - 62, y + h - 20, 5, YELLOW);
}

function iconJet(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY);
  fillRect(x, y + h - 42, w, 42, BLUE);
  fillTri(x, y + h - 42, x, y + 44, x + 110, y + h - 42, GREEN);
  fillTri(x + w, y + h - 42, x + w, y + 44, x + w - 110, y + h - 42, GREEN);
  const cx = x + w / 2;
  const cy = y + 42;
  fillTri(cx - 118, cy + 10, cx - 92, cy - 22, cx - 78, cy + 8, NAVY);
  fillPoly([[cx - 124, cy + 12], [cx - 40, cy + 2], [cx + 70, cy - 2], [cx + 132, cy + 6], [cx + 72, cy + 14], [cx - 30, cy + 18], [cx - 96, cy + 20]], NAVY);
  fillTri(cx - 6, cy + 12, cx + 30, cy + 38, cx + 62, cy + 12, NAVY);
  fillTri(cx - 96, cy + 16, cx - 122, cy + 30, cx - 70, cy + 18, NAVY);
  fillEllipse(cx + 58, cy + 3, 22, 5, SKY);
  fillCircle(cx + 112, cy + 7, 3, RED);
  const bx = cx - 36;
  const by = y + h - 30;
  fillPoly([[bx - 42, by], [bx + 42, by], [bx + 28, by + 16], [bx - 28, by + 16]], WHITE);
  fillRect(bx - 16, by - 12, 32, 12, NAVY);
  thickLine(bx, by - 12, bx, by - 28, 3, BLACK);
  fillCircle(bx, by - 30, 4, RED);
  thickLine(bx - 62, by + 10, bx - 44, by + 10, 3, WHITE);
  thickLine(bx + 44, by + 10, bx + 66, by + 10, 3, WHITE);
}

function iconCity(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [28, 38, 66]);
  const base = y + h - 6;
  const heights = [62, 86, 54, 96, 70, 58, 80];
  let bx = x + 26;
  for (let i = 0; i < heights.length; i++) {
    const bh = heights[i];
    fillRect(bx, base - bh, 42, bh, [58, 70, 96]);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 2; c++) {
        if ((i + r + c) % 2 === 0) fillRect(bx + 8 + c * 18, base - bh + 8 + r * 16, 7, 8, YELLOW);
      }
    }
    bx += 56;
  }
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const px = x + 40 + t * (w - 110);
    const py = y + 74 - Math.sin(t * Math.PI) * 52;
    fillCircle(px, py, 3, WHITE);
  }
  const mx = x + w - 86;
  const my = y + 52;
  fillTri(mx, my, mx + 28, my + 8, mx + 4, my + 14, RED);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    thickLine(mx - 28, my + 6, mx - 28 + Math.cos(a) * 24, my + 6 + Math.sin(a) * 24, 4, YELLOW);
  }
  fillCircle(mx - 28, my + 6, 8, ORANGE);
}

function drawKing(cx: number, baseY: number, s: number, c: Color): void {
  fillRect(cx - 16 * s, baseY - 8 * s, 32 * s, 8 * s, c);
  fillPoly([[cx - 12 * s, baseY - 8 * s], [cx - 7 * s, baseY - 34 * s], [cx + 7 * s, baseY - 34 * s], [cx + 12 * s, baseY - 8 * s]], c);
  fillRect(cx - 3 * s, baseY - 52 * s, 6 * s, 20 * s, c);
  fillRect(cx - 9 * s, baseY - 46 * s, 18 * s, 6 * s, c);
}

function drawKnight(cx: number, baseY: number, s: number, c: Color): void {
  fillRect(cx - 16 * s, baseY - 8 * s, 32 * s, 8 * s, c);
  fillPoly([
    [cx - 12 * s, baseY - 8 * s],
    [cx - 10 * s, baseY - 30 * s],
    [cx + 2 * s, baseY - 44 * s],
    [cx + 14 * s, baseY - 38 * s],
    [cx + 10 * s, baseY - 28 * s],
    [cx + 2 * s, baseY - 26 * s],
    [cx + 8 * s, baseY - 8 * s],
  ], c);
  fillCircle(cx + 4 * s, baseY - 38 * s, 2 * s, PAPER);
}

function iconChess(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [236, 224, 198]);
  const size = 92;
  const bx = x + w / 2 - size / 2 - 70;
  const by = y + 7;
  const cell = size / 4;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      fillRect(bx + c * cell, by + r * cell, cell, cell, (r + c) % 2 === 0 ? WHITE : BLACK);
    }
  }
  strokeRect(bx, by, size, size, 3, BROWN);
  drawKing(x + w / 2 + 54, y + h - 12, 1.6, BLACK);
  drawKnight(x + w / 2 + 126, y + h - 12, 1.6, NAVY2);
}

interface Panel {
  kicker: string;
  headline: string;
  line: string;
  icon: (x: number, y: number, w: number, h: number) => void;
}

const PANELS: Panel[] = [
  { kicker: "CHINA", headline: "TUNNEL FIRE KILLS 26", line: "Truck blaze traps bus in Fujian tunnel.", icon: iconTunnel },
  { kicker: "USA", headline: "FIRING SQUAD EXECUTION", line: "Fort Hood shooter Hasan executed; first since WWII.", icon: iconCourthouse },
  { kicker: "PAKISTAN", headline: "MINE ATTACK KILLS 8", line: "Gunmen seize hostages at Reko Diq gold mine.", icon: iconMine },
  { kicker: "GULF", headline: "F-16 DOWN NEAR HORMUZ", line: "Pilot rescued by drone boat; cause disputed.", icon: iconJet },
  { kicker: "RED SEA", headline: "MISSILES OVER RIYADH", line: "Houthi missile hits pier; Saudi coalition strikes back.", icon: iconCity },
  { kicker: "CHESS", headline: "SINDAROV HOLDS LEAD", line: "Game 9 drawn; Sindarov leads Gukesh 5.5-3.5.", icon: iconChess },
];

function drawPanel(p: Panel, x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, PAPER);
  strokeRect(x, y, w, h, 3, NAVY);
  fillRect(x, y, w, 7, RED);
  const tx = x + 18;
  const tw = w - 36;
  drawText(p.kicker, tx, y + 18, 2, RED);
  const afterHead = drawWrapped(p.headline, tx, y + 44, 3, tw, NAVY, 6);
  drawWrapped(p.line, tx, afterHead + 6, 2, tw, INK, 6);
  const iconH = 106;
  const iconY = y + h - iconH - 12;
  p.icon(tx, iconY, tw, iconH);
  strokeRect(tx, iconY, tw, iconH, 2, NAVY);
}

function render(): void {
  fillRect(0, 0, W, H, CREAM);
  fillRect(0, 0, W, 148, NAVY);
  fillRect(0, 148, W, 10, RED);
  drawTextCentered("SUNDAY 6 DECEMBER 2026", W / 2, 30, 6, WHITE);
  drawTextCentered("THE WORLD IN ONE IMAGE", W / 2, 94, 3, YELLOW);

  const margin = 32;
  const gapX = 20;
  const gapY = 16;
  const gridY = 176;
  const panelW = (W - margin * 2 - gapX) / 2;
  const panelH = 248;
  for (let i = 0; i < PANELS.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = margin + col * (panelW + gapX);
    const y = gridY + row * (panelH + gapY);
    drawPanel(PANELS[i], x, y, panelW, panelH);
  }

  const footerY = 968;
  fillRect(0, footerY, W, H - footerY, NAVY);
  fillRect(0, footerY, W, 6, RED);
  drawTextCentered("CHINA - USA - PAKISTAN - GULF - RED SEA - CHESS", W / 2, footerY + 18, 3, WHITE);
}

const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    const rowStart = y * (1 + W * 3);
    raw[rowStart] = 0;
    raw.set(pixels.subarray(y * W * 3, (y + 1) * W * 3), rowStart + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([signature, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

render();
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "entry.png"), encodePng());
