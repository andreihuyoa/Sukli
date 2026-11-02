import { getDb } from "../db/client";
import { CatalogStore } from "./store";
export type { CatalogItem } from "./store";
const store = () => new CatalogStore(getDb().$client);
export const ensureCatalogSeed = () => store().ensureSeed();
export const catalogCategories = () => store().categories();
export const searchCatalog = (
  query = "",
  categoryId = "",
  limit = 24,
  offset = 0
) => store().search(query, categoryId, limit, offset);
