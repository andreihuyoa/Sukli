export type ServiceKind = "cash_in" | "cash_out" | "load";
export type FeeMode = "extra" | "withheld";
export function parseMoney(value: string): number {
  const input = value.trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(input))
    throw new Error(
      "Enter an amount with at most two decimal places (for example, 10,000.00)."
    );
  const [whole, fraction = ""] = input.replace(/,/g, "").split(".");
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  assertMoney(result);
  return result;
}
// Presentation only: never round in-progress text or change native selection.
export function formatMoneyInput(value: string): string {
  const input = value.trim();
  if (!input) return "";
  try {
    parseMoney(input);
  } catch {
    return value;
  }
  const [whole, fraction] = input.replace(/,/g, "").split(".");
  return (
    whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") +
    (fraction === undefined ? "" : "." + fraction)
  );
}
export function assertMoney(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0 || value > 100000000000)
    throw new Error("Amount is outside the supported range.");
}
export function formatMoney(value: number): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
  }).format(value / 100);
}
export function businessDate(time: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(time);
}
export function calculateService(
  kind: ServiceKind,
  principal: number,
  fee: number,
  charge: number,
  feeMode: FeeMode
) {
  if (!["cash_in", "cash_out", "load"].includes(kind))
    throw new Error("Choose a transaction type.");
  if (!["extra", "withheld"].includes(feeMode))
    throw new Error("Choose how the fee is collected.");
  [principal, fee, charge].forEach(assertMoney);
  if (!principal)
    throw new Error("Transaction amount must be greater than zero.");
  if (feeMode === "withheld" && (kind !== "cash_out" || fee > principal))
    throw new Error(
      "Withholding is only supported for cash-out, up to its amount."
    );
  return kind === "cash_out"
    ? {
        cashIn: feeMode === "extra" ? fee : 0,
        cashOut: principal - (feeMode === "withheld" ? fee : 0),
        walletDelta: principal - charge,
      }
    : { cashIn: principal + fee, cashOut: 0, walletDelta: -principal - charge };
}
