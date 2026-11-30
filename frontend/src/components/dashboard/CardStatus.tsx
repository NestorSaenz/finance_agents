"use client";

import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";

import { useMoney } from "@/context/CurrencyContext";
import type {
  CardPaymentItem,
  CreditCardStatusList,
  Transaction,
} from "@/lib/types";

import { barTone, CardFigures, CardStatement } from "./CardStatusParts";
import { CardStatusCompactRow } from "./CardStatusCompactRow";

/** "Compras de julio de 2026" for a pinned month, else "Compras del mes" for the
 *  current/relative views where no specific month is selected. */
function chargesHeading(period: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) return "Compras del mes";
  const d = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  return `Compras de ${d.toLocaleDateString("es-ES", { month: "long", year: "numeric" })}`;
}

function pushInto<T>(map: Map<string, T[]>, key: string, value: T): void {
  const bucket = map.get(key);
  if (bucket) bucket.push(value);
  else map.set(key, [value]);
}

interface CardStatusProps {
  data: CreditCardStatusList;
  /** This period's transactions — a card's charges are filtered from these. */
  transactions: Transaction[];
  /** This period's card payments (already carry card_id). */
  payments: CardPaymentItem[];
  /** The selected period, to label the charges heading ("Compras de julio…"). */
  period: string;
  /** Dense rows (the redesign); opening one shows the same detail. Default: off. */
  compact?: boolean;
}

export function CardStatus({
  data,
  transactions,
  payments,
  period,
  compact = false,
}: CardStatusProps) {
  // One card's detail expands at a time (classic accordion), keeping the panel tidy.
  const [openId, setOpenId] = useState<string | null>(null);

  // Group charges/payments by card ONCE, so each row just reads its slice.
  const chargesByCard = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of transactions) {
      if (tx.transaction_type === "expense" && tx.card_id) pushInto(map, tx.card_id, tx);
    }
    return map;
  }, [transactions]);

  const paymentsByCard = useMemo(() => {
    const map = new Map<string, CardPaymentItem[]>();
    for (const p of payments) pushInto(map, p.card_id, p);
    return map;
  }, [payments]);

  if (data.cards.length === 0) return null;

  const heading = chargesHeading(period);

  return (
    <div className="flex flex-col gap-3">
      {data.cards.map((c) => {
        const Row = compact ? CardStatusCompactRow : CardStatusRow;
        return (
          <Row
            key={c.card.id}
            status={c}
            heading={heading}
            charges={chargesByCard.get(c.card.id) ?? []}
            payments={paymentsByCard.get(c.card.id) ?? []}
            isOpen={openId === c.card.id}
            onToggle={() => setOpenId((id) => (id === c.card.id ? null : c.card.id))}
          />
        );
      })}
    </div>
  );
}

function CardStatusRow({
  status: c,
  heading,
  charges,
  payments,
  isOpen,
  onToggle,
}: {
  status: CreditCardStatusList["cards"][number];
  heading: string;
  charges: Transaction[];
  payments: CardPaymentItem[];
  isOpen: boolean;
  onToggle: () => void;
}) {
  const money = useMoney();
  const pct = c.utilization;
  // The server is authoritative on live vs past: it only fills the statement
  // period for a live view, so this can never disagree with the figures shown
  // (a browser-clock check would, around midnight UTC at a month boundary).
  const historical = c.statement_start === null;
  const hasStatement = charges.length > 0 || payments.length > 0;
  const regionId = `card-stmt-${c.card.id}`;

  // Disclosure toggle carries ONLY phrasing content (name + chevron); the
  // progress bar and the summary <dl> stay static outside the button.
  const header = (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate text-sm font-semibold text-ink">{c.card.name}</span>
        {hasStatement && (
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-muted transition-transform motion-reduce:transition-none ${
              isOpen ? "rotate-180" : ""
            }`}
            aria-hidden
          />
        )}
      </span>
      <span className="shrink-0 text-xs text-muted">
        Corte {c.card.cutoff_day} · Pago {c.card.payment_day}
      </span>
    </>
  );

  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      {hasStatement ? (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          // Only reference the region while it's actually in the DOM (rendered on open).
          aria-controls={isOpen ? regionId : undefined}
          aria-label={`Ver movimientos de ${c.card.name}`}
          className="-my-1 flex w-full items-baseline justify-between gap-2 rounded-md py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
        >
          {header}
        </button>
      ) : (
        <div className="flex items-baseline justify-between gap-2">{header}</div>
      )}

      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all ${barTone(pct)}`}
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </div>

      <p className="mt-2 text-sm text-ink">
        <span className="font-semibold">{money(c.balance)}</span>
        <span className="text-muted"> de deuda total / {money(c.card.credit_limit)}</span>
      </p>

      <CardFigures status={c} historical={historical} />

      {hasStatement && isOpen && (
        <CardStatement
          id={regionId}
          cardName={c.card.name}
          heading={heading}
          charges={charges}
          payments={payments}
        />
      )}
    </div>
  );
}

