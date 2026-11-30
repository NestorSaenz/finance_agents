"use client";

import { ChevronDown } from "lucide-react";

import { useMoney } from "@/context/CurrencyContext";
import { formatDayMonth } from "@/lib/format";
import type { CardPaymentItem, Transaction } from "@/lib/types";

import { barTone, CardFigures, CardStatement, type CardStatusItem } from "./CardStatusParts";

interface CardStatusCompactRowProps {
  status: CardStatusItem;
  heading: string;
  charges: Transaction[];
  payments: CardPaymentItem[];
  isOpen: boolean;
  onToggle: () => void;
}

/** A dense card row: name, debt / limit, bar, and Disponible + next payment on one
 *  line. The button's accessible name is its whole text (debt, limit, available, next
 *  payment), led by a screen-reader-only "Ver detalle de". Opening it shows the SAME
 *  detail as the regular row (all the figures and the statement), so nothing is lost
 *  by compacting. */
export function CardStatusCompactRow({
  status: c,
  heading,
  charges,
  payments,
  isOpen,
  onToggle,
}: CardStatusCompactRowProps) {
  const money = useMoney();
  const historical = c.statement_start === null;
  const hasStatement = charges.length > 0 || payments.length > 0;
  const regionId = `card-detail-${c.card.id}`;

  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={isOpen ? regionId : undefined}
        className="flex min-h-11 w-full flex-col justify-center gap-1 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
      >
        <span className="flex items-baseline justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-ink">
              <span className="sr-only">Ver detalle de </span>
              {c.card.name}
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-muted transition-transform motion-reduce:transition-none ${
                isOpen ? "rotate-180" : ""
              }`}
              aria-hidden
            />
          </span>
          <span className="shrink-0 text-sm tabular-nums text-ink">
            <span className="font-semibold">{money(c.balance)}</span>
            <span className="text-muted"> / {money(c.card.credit_limit)}</span>
          </span>
        </span>
        <span className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <span
            className={`block h-full rounded-full ${barTone(c.utilization)}`}
            style={{ width: `${Math.min(c.utilization, 100)}%` }}
          />
        </span>
        <span className="text-xs text-muted">
          {/* emerald-700, not text-positive: small text needs the AA contrast. */}
          Disponible <span className="font-medium text-emerald-700">{money(c.available)}</span> ·{" "}
          {historical ? "Fecha de pago" : "Próximo pago"} {formatDayMonth(c.next_payment_date)}
        </span>
      </button>

      {isOpen && (
        <div id={regionId} className="mt-2 border-t border-line pt-2">
          <p className="text-xs text-muted">
            Corte {c.card.cutoff_day} · Pago {c.card.payment_day}
          </p>
          <CardFigures status={c} historical={historical} />
          {hasStatement && (
            <CardStatement
              id={`card-stmt-${c.card.id}`}
              cardName={c.card.name}
              heading={heading}
              charges={charges}
              payments={payments}
            />
          )}
        </div>
      )}
    </div>
  );
}
