import type { PosSettings, Product, Sale } from "./pos-types";
import { DEFAULT_SYNC_URL } from "./pos-utils";

interface ApiResult {
  ok: boolean;
  error?: string;
  products?: Product[];
  syncedAt?: string;
  wooOrderId?: number;
  wooOrderNumber?: string;
}

function endpoint(settings: PosSettings): string {
  if (settings.syncUrl.trim()) return settings.syncUrl.replace(/\/$/, "");
  if (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost") {
    return DEFAULT_SYNC_URL;
  }
  return window.location.origin;
}

async function callPosApi(settings: PosSettings, body: Record<string, unknown>): Promise<ApiResult> {
  if (!settings.tillKey) throw new Error("Add the till sync key in Settings before syncing.");
  const response = await fetch(`${endpoint(settings)}/api/public/pos`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-pos-key": settings.tillKey },
    body: JSON.stringify(body),
  });
  const result = (await response.json().catch(() => ({ ok: false, error: "The sync service returned an invalid response." }))) as ApiResult;
  if (!response.ok || !result.ok) throw new Error(result.error ?? `Sync failed (${response.status}).`);
  return result;
}

export async function checkStoreConnection(settings: PosSettings): Promise<string> {
  await callPosApi(settings, { action: "health" });
  return "WooCommerce is connected and ready.";
}

export async function pullStoreProducts(settings: PosSettings): Promise<{ products: Product[]; syncedAt: string }> {
  const result = await callPosApi(settings, { action: "products" });
  if (!result.products || !result.syncedAt) throw new Error("The store returned no product data.");
  return { products: result.products, syncedAt: result.syncedAt };
}

export async function pushCashSale(settings: PosSettings, sale: Sale): Promise<{ wooOrderId: number; wooOrderNumber: string }> {
  const result = await callPosApi(settings, { action: "sale", sale });
  if (!result.wooOrderId) throw new Error("The store did not return an order number.");
  return { wooOrderId: result.wooOrderId, wooOrderNumber: result.wooOrderNumber ?? String(result.wooOrderId) };
}
