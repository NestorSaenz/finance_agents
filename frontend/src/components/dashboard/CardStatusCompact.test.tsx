import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { CurrencyProvider } from "@/context/CurrencyContext";
import { formatMoney } from "@/lib/format";
import type {
  CardPaymentItem,
  CreditCardStatusItem,
  CreditCardStatusList,
  Transaction,
} from "@/lib/types";

import { CardStatus } from "./CardStatus";

const card: CreditCardStatusItem = {
  card: { id: "card-1", name: "Visa BBVA", credit_limit: "5000000", cutoff_day: 15, payment_day: 5 },
  cycle_start: "2026-07-16",
  cycle_end: "2026-08-15",
  spent_cycle: "200000",
  balance: "500000",
  available: "4500000",
  utilization: 10,
  next_payment_date: "2026-08-05",
  statement_start: "2026-06-16",
  statement_end: "2026-07-15",
  statement_amount: "300000",
  overdue_amount: "50000",
};
const data: CreditCardStatusList = {
  cards: [card],
  total_limit: "0",
  total_balance: "0",
  total_available: "0",
};
const charge: Transaction = {
  id: "tx-1",
  amount: "304139",
  description: "Euro Arkadia",
  transaction_type: "expense",
  category: "mercado",
  payment_method: "credito",
  card_id: "card-1",
  transaction_date: "2026-07-25",
  budget_date: "2026-08-05",
  created_at: "2026-07-25T00:00:00Z",
};
const payment: CardPaymentItem = {
  card_id: "card-1",
  card_name: "Visa BBVA",
  amount: "1500000",
  payment_date: "2026-07-05",
};

function renderCards(compact: boolean, historicalCard = false) {
  const item = historicalCard ? { ...card, statement_start: null } : card;
  return render(
    <CurrencyProvider currency="COP">
      <CardStatus
        data={{ ...data, cards: [item] }}
        transactions={[charge]}
        payments={[payment]}
        period="este_mes"
        compact={compact}
      />
    </CurrencyProvider>,
  );
}

describe("CardStatus compact", () => {
  it("shows one dense row: name, debt / limit, and Disponible + next payment on one line", () => {
    renderCards(true);
    const row = screen.getByRole("button", { name: /Ver detalle de Visa BBVA/ });
    const text = (row.textContent ?? "").replace(/\s/g, " ");
    expect(text).toContain("Visa BBVA");
    expect(text).toContain(formatMoney(500000).replace(/\s/g, " "));
    expect(text).toContain(formatMoney(5000000).replace(/\s/g, " "));
    expect(text).toContain("Disponible");
    expect(text).toContain("Próximo pago");
    expect(row.className).toContain("min-h-11");
    expect(row).toHaveAttribute("aria-expanded", "false");
    // The long figures are not on screen until it is opened.
    expect(screen.queryByText("Gastado en el mes")).toBeNull();
  });

  it("opening it shows the SAME detail as the regular row (all figures + the statement)", async () => {
    const compact = renderCards(true);
    await userEvent.click(screen.getByRole("button", { name: /Ver detalle de Visa BBVA/ }));
    const labels = ["Disponible", "Gastado en el mes", "Próximo pago", "Vencido sin pagar"];
    for (const label of labels) {
      expect(screen.getAllByText(label, { selector: "dt" })).toHaveLength(1);
    }
    expect(screen.getByText(/A pagar/, { selector: "dt" })).toBeInTheDocument();
    expect(screen.getByText("Euro Arkadia")).toBeInTheDocument();
    expect(screen.getByText("Pago a la tarjeta")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Movimientos de Visa BBVA" })).toBeInTheDocument();
    const compactDt = Array.from(document.querySelectorAll("dt")).map((d) => d.textContent);
    compact.unmount();

    renderCards(false);
    await userEvent.click(screen.getByRole("button", { name: "Ver movimientos de Visa BBVA" }));
    const regularDt = Array.from(document.querySelectorAll("dt")).map((d) => d.textContent);
    expect(compactDt).toEqual(regularDt);
  });

  it("a past month says 'Fecha de pago' in the dense line", () => {
    renderCards(true, true);
    expect(screen.getByRole("button", { name: /Ver detalle de Visa BBVA/ }).textContent).toContain(
      "Fecha de pago",
    );
  });

  it("collapses again with the same button", async () => {
    renderCards(true);
    const row = screen.getByRole("button", { name: /Ver detalle de Visa BBVA/ });
    await userEvent.click(row);
    expect(row).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(row);
    expect(screen.queryByText("Gastado en el mes")).toBeNull();
  });

  it("without compact the markup is the regular one (no 'Ver detalle' button)", () => {
    renderCards(false);
    expect(screen.queryByRole("button", { name: /Ver detalle de/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Ver movimientos de Visa BBVA" })).toBeInTheDocument();
    expect(screen.getByText("Gastado en el mes")).toBeInTheDocument();
  });
});

describe("CardStatus compact accessible name", () => {
  it("the button's name carries the debt, the limit, Disponible and the next payment", () => {
    renderCards(true);
    const name = (
      screen.getByRole("button", { name: /Ver detalle de Visa BBVA/ }).textContent ?? ""
    ).replace(/\s/g, " ");
    expect(name.startsWith("Ver detalle de Visa BBVA")).toBe(true);
    expect(name).toContain(formatMoney(500000).replace(/\s/g, " "));
    expect(name).toContain(formatMoney(5000000).replace(/\s/g, " "));
    expect(name).toContain("Disponible");
    expect(name).toContain("Próximo pago");
  });

  it("debt and limit stay in the (still visible) button when it is expanded", async () => {
    renderCards(true);
    const row = screen.getByRole("button", { name: /Ver detalle de Visa BBVA/ });
    await userEvent.click(row);
    const text = (row.textContent ?? "").replace(/\s/g, " ");
    expect(text).toContain(formatMoney(500000).replace(/\s/g, " "));
    expect(text).toContain(formatMoney(5000000).replace(/\s/g, " "));
  });
});
