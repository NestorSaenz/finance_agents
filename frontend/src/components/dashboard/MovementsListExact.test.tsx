import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { CurrencyProvider } from "@/context/CurrencyContext";
import type { CardPaymentsList, Transaction } from "@/lib/types";

import { CardPayments } from "./CardPayments";
import { MovementsList } from "./MovementsList";

function tx(over: Partial<Transaction> = {}): Transaction {
  return {
    id: "t1",
    amount: "26.52",
    description: "Flypass",
    transaction_type: "expense",
    category: "transporte",
    payment_method: "efectivo",
    card_id: null,
    transaction_date: "2026-11-10",
    budget_date: "2026-11-10",
    created_at: "2026-11-10T00:00:00Z",
    ...over,
  };
}

describe("movement rows show exact cents (COP)", () => {
  it("a 26.52 expense reads 26,52 in its row, not 27", () => {
    render(
      <CurrencyProvider currency="COP">
        <MovementsList transactions={[tx()]} cards={null} payments={null} contributions={null} />
      </CurrencyProvider>,
    );
    const row = screen.getByText("Flypass").closest("li") as HTMLElement;
    expect(row.textContent).toMatch(/26,52/);
  });

  it("the totals header stays rounded (no decimals)", async () => {
    render(
      <CurrencyProvider currency="COP">
        <MovementsList transactions={[tx()]} cards={null} payments={null} contributions={null} />
      </CurrencyProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: /Efectivo/ }));
    const header = screen.getByText(/movimiento\(s\)/);
    expect(header.textContent).toMatch(/27/);
    expect(header.textContent).not.toMatch(/26,52|,52/);
  });

  it("whole-peso rows have no ',00'", () => {
    render(
      <CurrencyProvider currency="COP">
        <MovementsList
          transactions={[tx({ amount: "40000", description: "Gasolina" })]}
          cards={null}
          payments={null}
          contributions={null}
        />
      </CurrencyProvider>,
    );
    const row = screen.getByText("Gasolina").closest("li") as HTMLElement;
    expect(row.textContent).not.toMatch(/,00/);
  });

  it("card payments: each payment shows cents, the total does not", () => {
    const data: CardPaymentsList = {
      payments: [{ card_id: "c", card_name: "Nu", amount: "100.40", payment_date: "2026-11-02" }],
      total: "100.40",
    };
    render(
      <CurrencyProvider currency="COP">
        <CardPayments data={data} />
      </CurrencyProvider>,
    );
    const texts = screen.getAllByText(/100/).map((el) => el.textContent ?? "");
    expect(texts.some((t) => /100,40/.test(t))).toBe(true); // the payment
    expect(texts.some((t) => /^\s*100\s|\b100\s*\$/.test(t) && !/,40/.test(t))).toBe(true); // total
  });
});
