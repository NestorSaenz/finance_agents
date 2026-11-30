"use client";

import { useMemo } from "react";

import { useMoney } from "@/context/CurrencyContext";
import { categoryLabel, formatDayMonth } from "@/lib/format";
import type { CardPaymentItem, CreditCardStatusList, Transaction } from "@/lib/types";

import { StatementRow } from "./StatementRow";

export type CardStatusItem = CreditCardStatusList["cards"][number];

/** Colour the debt bar by how much of the limit is used. */
export function barTone(pct: number): string {
  if (pct >= 90) return "bg-negative";
  if (pct >= 70) return "bg-amber-500";
  return "bg-brand-600";
}

/** The card's figures (Disponible, Gastado, next payment, amount due, overdue). */
export function CardFigures({
  status: c,
  historical,
}: {
  status: CardStatusItem;
  historical: boolean;
}) {
  const money = useMoney();
  return (
    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
      <dt className="text-muted">Disponible</dt>
      <dd className="text-right font-medium text-positive">{money(c.available)}</dd>
      <dt className="text-muted">Gastado en el mes</dt>
      <dd className="text-right text-ink">{money(c.spent_cycle)}</dd>
      {/* A past month spans two statements, so only the payment date inside that
          month applies; the amount due and arrears are live-only. */}
      {historical ? (
        <>
          <dt className="text-muted">Fecha de pago</dt>
          <dd className="text-right text-ink">{formatDayMonth(c.next_payment_date)}</dd>
        </>
      ) : (
        <>
          <dt className="text-muted">Próximo pago</dt>
          <dd className="text-right text-ink">{formatDayMonth(c.next_payment_date)}</dd>
          {c.statement_amount !== null && (
            <>
              <dt className="text-muted">
                A pagar
                {c.statement_end !== null && ` (corte ${formatDayMonth(c.statement_end)})`}
              </dt>
              <dd className="text-right font-medium text-ink">
                {money(c.statement_amount)}
              </dd>
            </>
          )}
          {c.overdue_amount !== null && Number(c.overdue_amount) > 0 && (
            <>
              <dt className="text-muted">Vencido sin pagar</dt>
              <dd className="text-right font-medium text-negative">
                {money(c.overdue_amount)}
              </dd>
            </>
          )}
        </>
      )}
    </dl>
  );
}

/** The expandable per-card mini statement: this month's charges and the payments
 *  made to the card, each with a subtotal. */
export function CardStatement({
  id,
  cardName,
  heading,
  charges,
  payments,
}: {
  id: string;
  cardName: string;
  heading: string;
  charges: Transaction[];
  payments: CardPaymentItem[];
}) {
  const money = useMoney();
  const sortedCharges = useMemo(
    () => [...charges].sort((a, b) => (a.transaction_date < b.transaction_date ? 1 : -1)),
    [charges],
  );
  const sortedPayments = useMemo(
    () => [...payments].sort((a, b) => (a.payment_date < b.payment_date ? 1 : -1)),
    [payments],
  );
  const chargesTotal = sortedCharges.reduce((s, t) => s + Number(t.amount), 0);
  const paymentsTotal = sortedPayments.reduce((s, p) => s + Number(p.amount), 0);

  return (
    <div
      id={id}
      role="region"
      aria-label={`Movimientos de ${cardName}`}
      className="mt-3 border-t border-line pt-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted">
        {sortedCharges.length > 0 && (
          <span>
            {heading}{" "}
            <span className="font-semibold text-negative">−{money(chargesTotal)}</span>
          </span>
        )}
        {sortedPayments.length > 0 && (
          <span>
            Pagos{" "}
            <span className="font-semibold text-positive">+{money(paymentsTotal)}</span>
          </span>
        )}
      </div>

      <ul className="mt-2 flex flex-col gap-2">
        {sortedCharges.map((tx) => (
          <StatementRow
            key={`charge-${tx.id}`}
            title={tx.description}
            meta={`${categoryLabel(tx.category)} · ${formatDayMonth(tx.transaction_date)}`}
            amount={tx.amount}
          />
        ))}
        {sortedPayments.map((p, i) => (
          <StatementRow
            key={`payment-${i}-${p.payment_date}`}
            title="Pago a la tarjeta"
            meta={`Abono · ${formatDayMonth(p.payment_date)}`}
            amount={p.amount}
            isInflow
          />
        ))}
      </ul>

      {sortedCharges.length > 0 && (
        <p className="mt-2 text-[11px] text-muted">
          Compras por fecha de compra; “Gastado en el mes” sigue tu ciclo de corte, así
          que pueden no coincidir.
        </p>
      )}
    </div>
  );
}

