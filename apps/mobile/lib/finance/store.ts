import {
  assertMoney,
  businessDate,
  calculateService,
  type FeeMode,
  type ServiceKind,
} from "./calculations";
export interface SqlStore {
  runSync(sql: string, ...params: (string | number | null)[]): unknown;
  getAllSync<T>(sql: string, ...params: (string | number | null)[]): T[];
  getFirstSync<T>(sql: string, ...params: (string | number | null)[]): T | null;
  withTransactionSync(task: () => void): void;
}
export interface Account {
  id: string;
  name: string;
  opening_centavos: number;
  balance_centavos: number;
}
export interface Entry {
  id: string;
  kind: ServiceKind;
  account_id: string;
  principal_centavos: number;
  fee_centavos: number;
  charge_centavos: number;
  cash_in_centavos: number;
  cash_out_centavos: number;
  wallet_delta_centavos: number;
  reference_suffix: string | null;
  created_at: number;
  occurred_at: number;
  reversed: number;
  account_balance_after_centavos: number;
  cash_balance_after_centavos: number;
}
export interface ServiceInput {
  id: string;
  kind: ServiceKind;
  accountId: string;
  principal: number;
  fee: number;
  charge: number;
  feeMode: FeeMode;
  referenceSuffix: string;
  occurredAt?: number;
}
export class LedgerStore {
  constructor(private sql: SqlStore) {}
  listAccounts(): Account[] {
    return this.sql.getAllSync<Account>(
      `SELECT a.*, a.opening_centavos + COALESCE(SUM(m.amount_centavos),0) AS balance_centavos FROM money_accounts a LEFT JOIN money_movements m ON m.account_id=a.id GROUP BY a.id ORDER BY a.created_at,a.name`
    );
  }
  createAccount(id: string, name: string, opening: number) {
    assertMoney(opening);
    if (!name.trim() || name.trim().length > 80)
      throw new Error("Account name must contain 1–80 characters.");
    this.assertOpenDay(Date.now());
    this.sql.runSync(
      "INSERT INTO money_accounts(id,name,opening_centavos,created_at) VALUES(?,?,?,?)",
      id,
      name.trim(),
      opening,
      Date.now()
    );
  }
  renameAccount(id: string, name: string) {
    if (["services-cash", "products-cash"].includes(id))
      throw new Error("Cash pool names are fixed.");
    if (!name.trim() || name.trim().length > 80)
      throw new Error("Account name must contain 1–80 characters.");
    if (!this.listAccounts().some((a) => a.id === id))
      throw new Error("Unknown account.");
    this.sql.runSync(
      "UPDATE money_accounts SET name=? WHERE id=?",
      name.trim(),
      id
    );
  }
  updateAccount(input: {
    id: string;
    accountId: string;
    name: string;
    observed: number;
    note: string;
  }) {
    assertMoney(input.observed);
    if (!input.name.trim() || input.name.trim().length > 80)
      throw new Error("Account name must contain 1–80 characters.");
    this.sql.withTransactionSync(() => {
      const account = this.listAccounts().find((a) => a.id === input.accountId);
      if (!account) throw new Error("Unknown account.");
      const now = Date.now();
      if (
        !this.operation(
          input.id,
          "account_update",
          JSON.stringify(input),
          input.note.trim(),
          null,
          now
        )
      )
        return;
      if (!["services-cash", "products-cash"].includes(account.id))
        this.sql.runSync(
          "UPDATE money_accounts SET name=? WHERE id=?",
          input.name.trim(),
          account.id
        );
      this.check(
        {
          id: input.id,
          accountId: account.id,
          observed: input.observed,
          adjust: true,
          note: input.note,
        },
        null,
        now
      );
    });
  }
  hasCashOpeningBalance(): boolean {
    return this.hasOpeningBalance("services-cash");
  }
  setCashOpeningBalance(opening: number) {
    this.setOpeningBalance("services-cash", opening);
  }
  hasProductsCashOpeningBalance(): boolean {
    return this.hasOpeningBalance("products-cash");
  }
  setProductsCashOpeningBalance(opening: number) {
    this.setOpeningBalance("products-cash", opening);
  }
  private hasOpeningBalance(accountId: "services-cash" | "products-cash") {
    return !!this.sql.getFirstSync(
      "SELECT id FROM ledger_drafts WHERE id=?",
      `${accountId}-opening-confirmed`
    );
  }
  private setOpeningBalance(
    accountId: "services-cash" | "products-cash",
    opening: number
  ) {
    assertMoney(opening);
    this.sql.withTransactionSync(() => {
      if (this.hasOpeningBalance(accountId))
        throw new Error("Opening cash cannot change after confirmation.");
      if (
        this.sql.getFirstSync(
          "SELECT id FROM money_movements WHERE account_id=? LIMIT 1",
          accountId
        ) ||
        this.sql.getFirstSync(
          "SELECT id FROM balance_checks WHERE account_id=? LIMIT 1",
          accountId
        ) ||
        this.sql.getFirstSync("SELECT id FROM day_closes LIMIT 1")
      )
        throw new Error(
          "Opening cash cannot change after recording transactions, balance checks or a daily close."
        );
      this.sql.runSync(
        "UPDATE money_accounts SET opening_centavos=? WHERE id=?",
        opening,
        accountId
      );
      this.sql.runSync(
        "INSERT INTO ledger_drafts(id,value) VALUES(?,'true')",
        `${accountId}-opening-confirmed`
      );
    });
  }
  listTransactions(filters: HistoryFilter = {}): Entry[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];
    if (filters.accountId) {
      clauses.push("t.account_id=?");
      params.push(filters.accountId);
    }
    if (filters.kind) {
      clauses.push("t.kind=?");
      params.push(filters.kind);
    }
    for (const [date, operator] of [
      [filters.from, " >= "],
      [filters.to, " <= "],
    ] as const) {
      if (date) {
        this.validateDate(date);
        clauses.push("t.business_date" + operator + "?");
        params.push(date);
      }
    }
    const limit = filters.limit ?? 100,
      offset = filters.offset ?? 0;
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 500 ||
      !Number.isInteger(offset) ||
      offset < 0
    )
      throw new Error("Invalid history page.");
    return this.sql.getAllSync<Entry>(
      `SELECT t.*, EXISTS(SELECT 1 FROM ledger_operations o WHERE o.original_id=t.id) AS reversed,
      (SELECT opening_centavos FROM money_accounts WHERE id=t.account_id) + COALESCE((SELECT SUM(amount_centavos) FROM money_movements WHERE account_id=t.account_id AND id <= (SELECT MAX(id) FROM money_movements WHERE event_id=t.id)),0) AS account_balance_after_centavos,
      (SELECT opening_centavos FROM money_accounts WHERE id='services-cash') + COALESCE((SELECT SUM(amount_centavos) FROM money_movements WHERE account_id='services-cash' AND id <= (SELECT MAX(id) FROM money_movements WHERE event_id=t.id)),0) AS cash_balance_after_centavos
      FROM financial_transactions t ${clauses.length ? "WHERE " + clauses.join(" AND ") : ""} ORDER BY t.created_at DESC,t.id DESC LIMIT ? OFFSET ?`,
      ...params,
      limit,
      offset
    );
  }
  completeService(input: ServiceInput) {
    const { id, kind, accountId, principal, fee, charge, feeMode } = input;
    if (!id.trim()) throw new Error("Missing operation identifier.");
    const suffix = input.referenceSuffix.trim();
    if (suffix && !/^\d{4}$/.test(suffix))
      throw new Error("Reference must be exactly four digits or blank.");
    const values = calculateService(kind, principal, fee, charge, feeMode);
    this.sql.withTransactionSync(() => {
      const existing = this.sql.getFirstSync<Entry & { fee_mode: string }>(
        "SELECT * FROM financial_transactions WHERE id=?",
        id
      );
      if (existing) {
        if (
          existing.kind !== kind ||
          existing.account_id !== accountId ||
          existing.principal_centavos !== principal ||
          existing.fee_centavos !== fee ||
          existing.charge_centavos !== charge ||
          existing.fee_mode !== feeMode ||
          existing.reference_suffix !== (suffix || null) ||
          (input.occurredAt !== undefined &&
            existing.occurred_at !== input.occurredAt)
        )
          throw new Error(
            "This operation was already saved with different values."
          );
        return;
      }
      if (!this.hasCashOpeningBalance())
        throw new Error("Confirm opening service cash first.");
      if (
        ["services-cash", "products-cash"].includes(accountId) ||
        !this.sql.getFirstSync(
          "SELECT id FROM money_accounts WHERE id=?",
          accountId
        )
      )
        throw new Error("Choose a wallet, bank or load account.");
      if (
        this.sql.getFirstSync("SELECT id FROM ledger_operations WHERE id=?", id)
      )
        throw new Error("Operation identifier already used.");
      const now = Date.now();
      this.assertOpenDay(now);
      const occurred = input.occurredAt ?? now;
      if (!Number.isSafeInteger(occurred) || occurred < 0 || occurred > now)
        throw new Error("Occurrence time must not be in the future.");
      this.sql.runSync(
        "INSERT INTO financial_transactions(id,kind,account_id,principal_centavos,fee_centavos,charge_centavos,fee_mode,cash_in_centavos,cash_out_centavos,wallet_delta_centavos,reference_suffix,created_at,business_date,occurred_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        id,
        kind,
        accountId,
        principal,
        fee,
        charge,
        feeMode,
        values.cashIn,
        values.cashOut,
        values.walletDelta,
        suffix || null,
        now,
        businessDate(now),
        occurred
      );
      if (values.cashIn)
        this.move(id, "services-cash", values.cashIn, "cash_received", now);
      if (values.cashOut)
        this.move(id, "services-cash", -values.cashOut, "cash_paid", now);
      if (values.walletDelta)
        this.move(id, accountId, values.walletDelta, "provider_movement", now);
      this.clearDraft();
    });
  }
  private validateDate(date: string) {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      new Date(date + "T00:00:00Z").toISOString().slice(0, 10) !== date
    )
      throw new Error("Use a valid YYYY-MM-DD date.");
  }
  private assertOpenDay(now: number) {
    if (
      this.sql.getFirstSync(
        "SELECT id FROM day_closes WHERE business_date=?",
        businessDate(now)
      )
    )
      throw new Error(
        "Today is closed. New entries can be recorded on the next business day."
      );
  }
  private operation(
    id: string,
    kind: string,
    payload: string,
    note: string,
    original: string | null,
    now: number
  ): boolean {
    if (!id.trim()) throw new Error("Missing operation identifier.");
    const existing = this.sql.getFirstSync<{ kind: string; payload: string }>(
      "SELECT kind,payload FROM ledger_operations WHERE id=?",
      id
    );
    if (existing) {
      if (existing.kind !== kind || existing.payload !== payload)
        throw new Error(
          "This operation was already saved with different values."
        );
      return false;
    }
    if (
      this.sql.getFirstSync(
        "SELECT id FROM financial_transactions WHERE id=?",
        id
      )
    )
      throw new Error("Operation identifier already used.");
    this.assertOpenDay(now);
    this.sql.runSync(
      "INSERT INTO ledger_operations VALUES(?,?,?,?,?,?,?)",
      id,
      kind,
      payload,
      note,
      original,
      now,
      businessDate(now)
    );
    return true;
  }
  transfer(input: TransferInput) {
    assertMoney(input.amount);
    if (!input.amount || input.from === input.to)
      throw new Error("Choose different accounts and an amount above zero.");
    this.sql.withTransactionSync(() => {
      for (const id of [input.from, input.to])
        if (
          !this.sql.getFirstSync("SELECT id FROM money_accounts WHERE id=?", id)
        )
          throw new Error("Unknown account.");
      const now = Date.now();
      if (
        !this.operation(
          input.id,
          "transfer",
          JSON.stringify(input),
          input.note.trim(),
          null,
          now
        )
      )
        return;
      if (!this.hasCashOpeningBalance())
        throw new Error("Confirm opening service cash first.");
      this.move(input.id, input.from, -input.amount, "transfer_out", now);
      this.move(input.id, input.to, input.amount, "transfer_in", now);
    });
  }
  reverseService(input: { id: string; originalId: string; note: string }) {
    if (!input.note.trim())
      throw new Error("Explain why this recorded entry is being reversed.");
    this.sql.withTransactionSync(() => {
      const now = Date.now();
      if (
        !this.sql.getFirstSync(
          "SELECT id FROM financial_transactions WHERE id=?",
          input.originalId
        )
      )
        throw new Error("Original transaction was not found.");
      if (
        !this.operation(
          input.id,
          "reversal",
          JSON.stringify(input),
          input.note.trim(),
          input.originalId,
          now
        )
      )
        return;
      const rows = this.sql.getAllSync<{
        account_id: string;
        amount_centavos: number;
      }>(
        "SELECT account_id,amount_centavos FROM money_movements WHERE event_id=?",
        input.originalId
      );
      for (const row of rows)
        this.move(
          input.id,
          row.account_id,
          -row.amount_centavos,
          "record_correction",
          now
        );
    });
  }
  dailySummary(date = businessDate(Date.now())) {
    this.validateDate(date);
    const totals = this.sql.getFirstSync<{
      principal: number;
      fees: number;
      charges: number;
      count: number;
    }>(
      "SELECT COALESCE(SUM(principal_centavos),0) principal,COALESCE(SUM(fee_centavos),0) fees,COALESCE(SUM(charge_centavos),0) charges,COUNT(*) count FROM financial_transactions WHERE business_date=?",
      date
    )!;
    const reversals = this.sql.getFirstSync<{
      principal: number;
      fees: number;
      charges: number;
      count: number;
    }>(
      "SELECT COALESCE(SUM(t.principal_centavos),0) principal,COUNT(*) count,COALESCE(SUM(t.fee_centavos),0) fees,COALESCE(SUM(t.charge_centavos),0) charges FROM ledger_operations o JOIN financial_transactions t ON t.id=o.original_id WHERE o.kind='reversal' AND o.business_date=?",
      date
    )!;
    return {
      ...totals,
      principal: totals.principal - reversals.principal,
      count: totals.count - reversals.count,
      fees: totals.fees - reversals.fees,
      charges: totals.charges - reversals.charges,
      netFees:
        totals.fees - reversals.fees - totals.charges + reversals.charges,
    };
  }
  listChecks(): BalanceCheck[] {
    return this.sql.getAllSync<BalanceCheck>(
      "SELECT * FROM balance_checks ORDER BY created_at DESC,id DESC LIMIT 100"
    );
  }
  listOperations(): LedgerOperation[] {
    return this.sql.getAllSync<LedgerOperation>(
      "SELECT * FROM ledger_operations ORDER BY created_at DESC,id DESC LIMIT 100"
    );
  }
  listCloses(): {
    id: string;
    business_date: string;
    created_at: number;
    note: string;
  }[] {
    return this.sql.getAllSync(
      "SELECT * FROM day_closes ORDER BY business_date DESC LIMIT 100"
    );
  }
  recordBalanceCheck(input: CheckInput) {
    this.sql.withTransactionSync(() => {
      const now = Date.now();
      if (
        !this.operation(
          input.id,
          "balance_check",
          JSON.stringify(input),
          input.note.trim(),
          null,
          now
        )
      )
        return;
      this.check(input, null, now);
    });
  }
  private check(input: CheckInput, closeId: string | null, now: number) {
    assertMoney(input.observed);
    const account = this.listAccounts().find((a) => a.id === input.accountId);
    if (!account) throw new Error("Unknown account.");
    const difference = input.observed - account.balance_centavos;
    if (input.adjust && difference && !input.note.trim())
      throw new Error(
        "Explain the balance adjustment. Unexplained differences may be recorded explicitly."
      );
    this.sql.runSync(
      "INSERT INTO balance_checks VALUES(?,?,?,?,?,?,?,?,?,?)",
      input.id,
      input.accountId,
      account.balance_centavos,
      input.observed,
      difference,
      input.adjust ? 1 : 0,
      input.note.trim(),
      now,
      businessDate(now),
      closeId
    );
    if (input.adjust && difference)
      this.move(
        input.id,
        input.accountId,
        difference,
        "reconciliation_adjustment",
        now
      );
  }
  closeDay(input: CloseInput) {
    this.sql.withTransactionSync(() => {
      const now = Date.now();
      if (
        !this.operation(
          input.id,
          "day_close",
          JSON.stringify(input),
          input.note.trim(),
          null,
          now
        )
      )
        return;
      const accounts = this.listAccounts();
      if (!this.hasCashOpeningBalance())
        throw new Error("Confirm opening service cash first.");
      if (
        input.checks.length !== accounts.length ||
        new Set(input.checks.map((c) => c.accountId)).size !==
          accounts.length ||
        accounts.some((a) => !input.checks.some((c) => c.accountId === a.id))
      )
        throw new Error("Check every account exactly once before closing.");
      this.sql.runSync(
        "INSERT INTO day_closes VALUES(?,?,?,?)",
        input.id,
        businessDate(now),
        now,
        input.note.trim()
      );
      for (const [index, check] of input.checks.entries())
        this.check({ ...check, id: input.id + ":" + index }, input.id, now);
    });
  }
  private move(
    event: string,
    account: string,
    amount: number,
    reason: string,
    now: number
  ) {
    this.sql.runSync(
      "INSERT INTO money_movements(event_id,account_id,amount_centavos,reason,created_at) VALUES(?,?,?,?,?)",
      event,
      account,
      amount,
      reason,
      now
    );
  }
  saveDraft(value: string) {
    this.sql.runSync(
      "INSERT INTO ledger_drafts(id,value) VALUES('service',?) ON CONFLICT(id) DO UPDATE SET value=excluded.value",
      value
    );
  }
  loadDraft(): string | null {
    return (
      this.sql.getFirstSync<{ value: string }>(
        "SELECT value FROM ledger_drafts WHERE id='service'"
      )?.value ?? null
    );
  }
  clearDraft() {
    this.sql.runSync("DELETE FROM ledger_drafts WHERE id='service'");
  }
}

export interface HistoryFilter {
  from?: string;
  to?: string;
  accountId?: string;
  kind?: ServiceKind;
  limit?: number;
  offset?: number;
}
export interface TransferInput {
  id: string;
  from: string;
  to: string;
  amount: number;
  note: string;
}
export interface CheckInput {
  id: string;
  accountId: string;
  observed: number;
  adjust: boolean;
  note: string;
}
export interface CloseInput {
  id: string;
  note: string;
  checks: Omit<CheckInput, "id">[];
}
export interface BalanceCheck {
  id: string;
  account_id: string;
  expected_centavos: number;
  observed_centavos: number;
  difference_centavos: number;
  adjusted: number;
  note: string;
  created_at: number;
  business_date: string;
  close_id: string | null;
}
export interface LedgerOperation {
  id: string;
  kind: string;
  note: string;
  original_id: string | null;
  created_at: number;
  business_date: string;
  payload: string;
}
