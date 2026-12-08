import { useCallback, useEffect, useState } from "react";
import type { PosDatabase, Product } from "./pos-types";
import { DEFAULT_SYNC_URL } from "./pos-utils";

const STORAGE_KEY = "fadronpos-database-v1";

export function createDemoProducts(): Product[] {
  const now = new Date().toISOString();
  const rows: Array<[string, string, string, number, number | null, string]> = [
    ["Sourdough loaf", "BAK-001", "850001001001", 450, 18, "Bakery"],
    ["Butter croissant", "BAK-002", "850001001002", 325, 24, "Bakery"],
    ["Whole milk 1L", "DAI-001", "850001002001", 249, 32, "Dairy"],
    ["Free-range eggs 12", "DAI-002", "850001002002", 549, 15, "Dairy"],
    ["Cheddar 250g", "DAI-003", "850001002003", 475, 12, "Dairy"],
    ["House coffee beans", "PAN-001", "850001003001", 1299, 20, "Pantry"],
    ["Organic penne 500g", "PAN-002", "850001003002", 289, 40, "Pantry"],
    ["Extra virgin olive oil", "PAN-003", "850001003003", 1099, 9, "Pantry"],
    ["Sparkling water 6pk", "DRK-001", "850001004001", 599, 22, "Drinks"],
    ["Orange juice 1L", "DRK-002", "850001004002", 399, 16, "Drinks"],
    ["Cold brew coffee", "DRK-003", "850001004003", 350, 30, "Drinks"],
    ["Sea salt chocolate", "SNK-001", "850001005001", 425, 27, "Snacks"],
    ["Sea salt crisps", "SNK-002", "850001005002", 225, 36, "Snacks"],
    ["Roasted almonds 200g", "SNK-003", "850001005003", 649, 14, "Snacks"],
    ["Bananas 1kg", "PRD-001", "850001006001", 219, null, "Produce"],
    ["Seasonal apples 1kg", "PRD-002", "850001006002", 379, null, "Produce"],
  ];
  return rows.map(([name, sku, barcode, priceCents, stock, category]) => ({
    id: `demo-${sku}`,
    wooId: null,
    name: name ?? "",
    sku: sku ?? "",
    barcode: barcode ?? "",
    priceCents: priceCents ?? 0,
    stock: stock ?? null,
    category: category ?? "General",
    updatedAt: now,
  }));
}

function emptyDatabase(): PosDatabase {
  return {
    version: 1,
    cashiers: [],
    products: [],
    sales: [],
    settings: {
      shopName: "FadronPOS",
      currency: "USD",
      syncUrl: DEFAULT_SYNC_URL,
      tillKey: "",
      printerName: "",
      drawerEnabled: true,
      reduceStock: true,
    },
    lastProductSyncAt: null,
    nextReceiptNumber: 1,
  };
}

function parseDatabase(raw: string | null): PosDatabase {
  if (!raw) return emptyDatabase();
  try {
    const parsed = JSON.parse(raw) as PosDatabase;
    if (parsed.version !== 1 || !Array.isArray(parsed.cashiers) || !Array.isArray(parsed.sales)) {
      return emptyDatabase();
    }
    return { ...emptyDatabase(), ...parsed, settings: { ...emptyDatabase().settings, ...parsed.settings } };
  } catch {
    return emptyDatabase();
  }
}

export function usePosDatabase() {
  const [database, setDatabase] = useState<PosDatabase>(emptyDatabase);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setDatabase(parseDatabase(localStorage.getItem(STORAGE_KEY)));
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(STORAGE_KEY, JSON.stringify(database));
  }, [database, ready]);

  const update = useCallback((updater: (current: PosDatabase) => PosDatabase) => {
    setDatabase((current) => updater(current));
  }, []);

  return { database, ready, update };
}
