import { getDb } from "../db/client";
import { RetailStore } from "./store";
export const retailStore = () => new RetailStore(getDb().$client);
