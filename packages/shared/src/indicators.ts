/**
 * Расчёт показателей воспроизводства по ТЗ «Отбор зверей v3».
 * Все функции чистые: на вход годовые записи (dbo.FarmYears), на выход показатели.
 */
import type { FemaleIndicators, MaleIndicators, Whelping, YearRecord } from './types';

/** Шифр щенения: б — благополучное, н — НБР (все мёртвые), а — аборт (щенков нет), п — пустая (щенения нет).
 *  ВНИМАНИЕ: правило — допущение прототипа, требует подтверждения. */
export type WhelpCode = 'б' | 'н' | 'а' | 'п';
export function whelpCode(w: Whelping | null | undefined): WhelpCode {
  if (!w || !w.date) return 'п';
  if ((w.live || 0) > 0) return 'б';
  if ((w.dead || 0) > 0) return 'н';
  return 'а';
}
export const whelpTotal = (w: Whelping | null | undefined) => (w ? (w.live || 0) + (w.dead || 0) : 0);

const round1 = (x: number) => Math.round(x * 10) / 10;
const safeDiv = (a: number, b: number) => (b ? a / b : 0);

/** Показатели самки за все годы. records — все годовые записи самки. */
export function femaleIndicators(records: YearRecord[], birthYear: number | null, currentYear: number): FemaleIndicators {
  const used = records.filter((r) => r.year <= currentYear);
  const years = birthYear ? Math.max(1, currentYear - birthYear) : Math.max(1, used.length);
  const withLitter = used.filter((r) => ['б', 'н', 'а'].includes(whelpCode(r.whelping)));
  const good = used.filter((r) => whelpCode(r.whelping) === 'б');
  const bornAll = used.reduce((s, r) => s + whelpTotal(r.whelping), 0);
  const liveAll = used.reduce((s, r) => s + (r.whelping?.live || 0), 0);
  const offAll = used.reduce((s, r) => s + (r.whelping?.droppedOff || 0), 0);
  const last = used.find((r) => r.year === currentYear) || used.sort((a, b) => b.year - a.year)[0];
  return {
    years,
    litters: withLitter.length,
    litterPct: Math.round(safeDiv(withLitter.length, years) * 100),
    fertility: round1(safeDiv(bornAll, good.length || withLitter.length)),
    yield: round1(safeDiv(offAll, years)),
    preservation: Math.round(safeDiv(offAll, liveAll) * 100),
    lastLive: last?.whelping?.live || 0,
    lastDroppedOff: last?.whelping?.droppedOff || 0,
  };
}

/** Коды примечаний: NП — пустая N последних лет подряд, NН — все щенки мёртвые, N0 — 0 на отсадку при живых. */
export function notesCodes(records: YearRecord[], currentYear: number): string[] {
  const sorted = records.filter((r) => r.year <= currentYear).sort((a, b) => b.year - a.year);
  const streak = (pred: (r: YearRecord) => boolean) => {
    let n = 0;
    for (const r of sorted) {
      if (pred(r)) n++;
      else break;
    }
    return n;
  };
  const p = streak((r) => whelpCode(r.whelping) === 'п' || whelpCode(r.whelping) === 'а');
  const h = streak((r) => whelpCode(r.whelping) === 'н');
  const z = streak((r) => (r.whelping?.live || 0) > 0 && (r.whelping?.droppedOff || 0) === 0);
  const out: string[] = [];
  if (p) out.push(`${Math.min(p, 3)}П`);
  if (h) out.push(`${Math.min(h, 3)}Н`);
  if (z) out.push(`${Math.min(z, 3)}0`);
  return out;
}

/** Показатели самца по годовым записям самок, где он указан Dad1..Dad3 (покрытия). */
export function maleIndicators(maleId: string, records: YearRecord[], baseline?: Partial<MaleIndicators>): MaleIndicators {
  const mine = records.filter((r) => r.coverings.some((c) => c.mate === maleId));
  const covered = mine.length + (baseline?.covered || 0);
  const gave = mine.filter((r) => ['б', 'н', 'а'].includes(whelpCode(r.whelping)));
  const good = mine.filter((r) => whelpCode(r.whelping) === 'б');
  const born = mine.reduce((s, r) => s + whelpTotal(r.whelping), 0) + (baseline?.born || 0);
  const live = mine.reduce((s, r) => s + (r.whelping?.live || 0), 0);
  const off = mine.reduce((s, r) => s + (r.whelping?.droppedOff || 0), 0);
  const gaveBirth = gave.length + (baseline?.gaveBirth || 0);
  return {
    covered,
    gaveBirth,
    gaveBirthPct: Math.round(safeDiv(gaveBirth, covered) * 100),
    born,
    fertility: round1(safeDiv(born, good.length || gaveBirth)),
    yield: round1(safeDiv(off, mine.length)),
    preservation: Math.round(safeDiv(off, live) * 100),
  };
}
