"use client";

import { useMoney } from "@/context/CurrencyContext";
import type { Committed } from "@/lib/committed";
import { formatPercent } from "@/lib/format";

const round1 = (n: number): number => Math.round(n * 10) / 10;

// Distinct in lightness (not only hue) so they read apart for color-blind users;
// no red anywhere in the savings. Legend squares reuse these exact classes.
const TOPES_BG = "bg-brand-700";
const METAS_BG = "bg-emerald-500";
const FREE_BG = "bg-slate-200 border border-line";

/** A share that rounds to 0 while the amount is not: never "0%" beside a full bar. */
function pctLabel(pct: number): string {
  return pct > 0 ? formatPercent(pct) : "menos de 0,1%";
}

/** "Comprometido del mes": what the user PROPOSED (topes + planned saving) against
 *  the income, as one stacked bar with a text legend (never color alone). The saving
 *  is never red; only the excess is. Reconciles with "Tus topes suman". */
export function CommittedCard({ data }: { data: Committed }) {
  const money = useMoney();
  const over = data.exceso > 0;
  // With an excess the bar is full and split in proportion to what was committed.
  const base = over ? data.total : data.total + data.libre;
  const width = (amount: number): string => `${base > 0 ? (amount / base) * 100 : 0}%`;
  const freePct = round1(Math.max(0, 100 - data.totalPct));
  const excessPct = round1(data.totalPct - 100);

  const spoken = [
    data.topes > 0 ? `topes ${money(data.topes)}` : null,
    data.metas > 0 ? `ahorro planificado ${money(data.metas)}` : null,
    !over && data.libre > 0 ? `sin asignar ${money(data.libre)}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <h4 className="text-xs font-medium uppercase tracking-wide text-muted">
        Comprometido del mes
      </h4>
      <p className="mt-1 text-lg font-semibold tabular-nums text-ink">
        {money(data.total)}{" "}
        <span className="text-sm font-medium text-muted">
          · {formatPercent(data.totalPct)} de tu ingreso
        </span>
      </p>

      <div
        role="img"
        aria-label={`Cómo se reparte tu ingreso: ${spoken}`}
        className="mt-3 flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-surface"
      >
        {data.topes > 0 && (
          <div className={`h-full ${TOPES_BG}`} style={{ width: width(data.topes) }} />
        )}
        {data.metas > 0 && (
          <div className={`h-full ${METAS_BG}`} style={{ width: width(data.metas) }} />
        )}
        {!over && data.libre > 0 && (
          <div className={`h-full ${FREE_BG}`} style={{ width: width(data.libre) }} />
        )}
      </div>

      <ul className="mt-3 flex flex-col gap-1.5 text-xs text-muted">
        {data.topes > 0 && (
          <li className="flex items-start gap-2">
            <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-sm ${TOPES_BG}`} aria-hidden />
            <span>
              Tus topes suman{" "}
              <span className="font-semibold tabular-nums text-ink">{money(data.topes)}</span> ·{" "}
              <span className="font-semibold tabular-nums text-ink">
                {formatPercent(data.topesPct)}
              </span>{" "}
              de tu ingreso
            </span>
          </li>
        )}
        {data.metas > 0 && (
          <li className="flex items-start gap-2">
            <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-sm ${METAS_BG}`} aria-hidden />
            <span>
              Ahorro planificado del mes{" "}
              <span className="font-semibold tabular-nums text-ink">{money(data.metas)}</span> ·{" "}
              <span className="font-semibold tabular-nums text-ink">
                {formatPercent(data.metasPct)}
              </span>
            </span>
          </li>
        )}
        {!over && data.libre > 0 && (
          <li className="flex items-start gap-2">
            <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-sm ${FREE_BG}`} aria-hidden />
            <span>
              Sin asignar{" "}
              <span className="font-semibold tabular-nums text-ink">{money(data.libre)}</span> ·{" "}
              <span className="font-semibold tabular-nums text-ink">{pctLabel(freePct)}</span>
            </span>
          </li>
        )}
        {data.overall && (
          <li>
            Tope general{" "}
            <span className="font-semibold tabular-nums text-ink">
              {money(data.overall.amount)}
            </span>{" "}
            · {formatPercent(data.overall.pct)} de tu ingreso (aparte del total)
          </li>
        )}
      </ul>

      {over && (
        <p className="mt-2 text-xs font-medium text-negative">
          Te pasas por {money(data.exceso)} ({pctLabel(excessPct)})
        </p>
      )}
      <p className="mt-2 text-xs text-muted">
        Es lo que te propusiste, no lo que gastaste. El ahorro planificado no cuenta como gasto.
      </p>
    </div>
  );
}
