import { getDb } from "../db/client";
import { createLocalId } from "../db/id";
import {
  LedgerStore,
  type ServiceInput,
  type HistoryFilter,
  type TransferInput,
  type CheckInput,
  type CloseInput,
} from "./store";
export type { Account, Entry, ServiceInput } from "./store";
const store = () => new LedgerStore(getDb().$client);
export const listAccounts = () => store().listAccounts();
export const listTransactions = (filters?: HistoryFilter) =>
  store().listTransactions(filters);
export const createAccount = (name: string, opening: number) =>
  store().createAccount(createLocalId(), name, opening);
export const completeService = (input: ServiceInput) =>
  store().completeService(input);
export const saveDraft = (value: string) => store().saveDraft(value);
export const loadDraft = () => store().loadDraft();
export const clearDraft = () => store().clearDraft();

export const setCashOpeningBalance = (opening: number) =>
  store().setCashOpeningBalance(opening);
export const hasCashOpeningBalance = () => store().hasCashOpeningBalance();
export const setProductsCashOpeningBalance = (opening: number) =>
  store().setProductsCashOpeningBalance(opening);
export const hasProductsCashOpeningBalance = () =>
  store().hasProductsCashOpeningBalance();

export const transfer = (input: TransferInput) => store().transfer(input);
export const reverseService = (input: {
  id: string;
  originalId: string;
  note: string;
}) => store().reverseService(input);
export const recordBalanceCheck = (input: CheckInput) =>
  store().recordBalanceCheck(input);
export const closeDay = (input: CloseInput) => store().closeDay(input);
export const listChecks = () => store().listChecks();
export const listOperations = () => store().listOperations();
export const listCloses = () => store().listCloses();

export const dailySummary = (date?: string) => store().dailySummary(date);

export const renameAccount = (id: string, name: string) =>
  store().renameAccount(id, name);

export const updateAccount = (
  input: Parameters<LedgerStore["updateAccount"]>[0]
) => store().updateAccount(input);
