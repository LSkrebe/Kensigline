/** The daily email's picture: two lines over 30 days, on one scale. Mail apps cannot draw lines themselves. */
import { CANVAS_FONT, canvasLib } from "../core/canvas-lib.js";
import { REPORT_COLORS, shortDay, type DayRow } from "./report-email.js";

const W = 400;
const H = 230;
const SCALE = 3;
const PLOT = { left: 34, right: W - 12, top: 22, bottom: H - 30 };

/** Whole numbers from 0 to at least `max`, in at most five round steps. */
export function axisTicks(max: number): number[] {
  const top = Math.max(1, max);
  const unit = 10 ** Math.floor(Math.log10(top));
  const step = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5].map((m) => m * unit).find((s) => Number.isInteger(s) && s * 4 >= top) ?? unit * 5;
  return Array.from({ length: Math.ceil(top / step) + 1 }, (_, i) => i * step);
}

export async function reportGraph(days: DayRow[], paymentsKnown: boolean): Promise<Buffer> {
  const { createCanvas } = await canvasLib();
  const canvas = createCanvas(W * SCALE, H * SCALE);
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = REPORT_COLORS.sheet;
  ctx.fillRect(0, 0, W, H);

  const ticks = axisTicks(Math.max(...days.map((d) => Math.max(d.visited, paymentsKnown ? d.paid : 0))));
  const x = (i: number) => PLOT.left + (i / Math.max(1, days.length - 1)) * (PLOT.right - PLOT.left);
  const y = (n: number) => PLOT.bottom - (n / ticks.at(-1)!) * (PLOT.bottom - PLOT.top);

  ctx.font = `14px ${CANVAS_FONT}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "right";
  ctx.lineWidth = 1;
  for (const t of ticks) {
    ctx.strokeStyle = t === 0 ? REPORT_COLORS.rule : REPORT_COLORS.grid;
    ctx.beginPath();
    ctx.moveTo(PLOT.left, y(t));
    ctx.lineTo(PLOT.right, y(t));
    ctx.stroke();
    ctx.fillStyle = REPORT_COLORS.muted;
    ctx.fillText(t.toLocaleString("en-US"), PLOT.left - 8, y(t));
  }
  const mid = Math.floor(days.length / 2);
  for (const [i, align] of [[0, "left"], [mid, "center"], [days.length - 1, "right"]] as const) {
    ctx.textAlign = align;
    ctx.fillText(shortDay(days[i]!.day), x(i), H - 12);
  }

  const line = (key: "visited" | "paid", color: string) => {
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.beginPath();
    days.forEach((d, i) => (i ? ctx.lineTo(x(i), y(d[key])) : ctx.moveTo(x(i), y(d[key]))));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x(days.length - 1), y(days.at(-1)![key]), 4.5, 0, Math.PI * 2);
    ctx.fill();
  };
  line("visited", REPORT_COLORS.visited);
  if (paymentsKnown) line("paid", REPORT_COLORS.paid);
  return canvas.toBuffer("image/png");
}
