import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type, x-pos-key",
  "cache-control": "no-store",
};

const saleSchema = z.object({
  id: z.string().uuid(),
  receiptNo: z.string().min(3).max(40),
  cashierName: z.string().min(1).max(100),
  createdAt: z.string().datetime(),
  currency: z.enum(["USD", "GBP", "EUR", "CAD"]),
  totalCents: z.number().int().positive().max(100_000_000),
  tenderedCents: z.number().int().positive().max(100_000_000),
  changeCents: z.number().int().nonnegative().max(100_000_000),
  lines: z.array(z.object({
    wooId: z.number().int().positive().nullable(),
    name: z.string().min(1).max(200),
    sku: z.string().max(100),
    quantity: z.number().int().positive().max(10_000),
    unitPriceCents: z.number().int().nonnegative().max(100_000_000),
    totalCents: z.number().int().nonnegative().max(100_000_000),
  })).min(1).max(200),
}).passthrough();

const requestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("health") }),
  z.object({ action: z.literal("products") }),
  z.object({ action: z.literal("sale"), sale: saleSchema }),
]);

type WooKeys = { gatewayKey: string; connectionKey: string };
type WooProduct = {
  id?: unknown;
  type?: unknown;
  name?: unknown;
  sku?: unknown;
  meta_data?: unknown;
  price?: unknown;
  regular_price?: unknown;
  stock_quantity?: unknown;
  categories?: unknown;
};
type WooOrder = { id?: unknown; number?: unknown; meta_data?: unknown };

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: corsHeaders });
}

function validTillKey(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

async function wooRequest(path: string, keys: WooKeys, init?: RequestInit): Promise<Response> {
  return fetch(`https://connector-gateway.lovable.dev/woocommerce${path}`, {
    ...init,
    redirect: "manual",
    headers: {
      authorization: `Bearer ${keys.gatewayKey}`,
      "x-connection-api-key": keys.connectionKey,
      "content-type": "application/json",
      ...init?.headers,
    },
  });
}

function money(cents: number): string {
  return (cents / 100).toFixed(2);
}

function barcodeFromMeta(meta: unknown): string {
  if (!Array.isArray(meta)) return "";
  const match = meta.find((entry) => {
    if (!entry || typeof entry !== "object") return false;
    const key = String((entry as { key?: unknown }).key ?? "").toLowerCase();
    return ["barcode", "_barcode", "ean", "_ean", "gtin", "_gtin"].includes(key);
  }) as { value?: unknown } | undefined;
  return match?.value ? String(match.value) : "";
}

export const Route = createFileRoute("/api/public/pos")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: corsHeaders }),
      POST: async ({ request }) => {
        const expectedTillKey = process.env["POS_TILL_KEY"];
        if (!validTillKey(request.headers.get("x-pos-key"), expectedTillKey)) {
          return json({ ok: false, error: "The till sync key is missing or incorrect." }, 401);
        }
        const gatewayKey = process.env["LOVABLE_API_KEY"];
        const connectionKey = process.env["WOOCOMMERCE_API_KEY"];
        if (!gatewayKey || !connectionKey) {
          return json({ ok: false, error: "WooCommerce is not connected to this app yet." }, 503);
        }
        let input: z.infer<typeof requestSchema>;
        try {
          input = requestSchema.parse(await request.json());
        } catch {
          return json({ ok: false, error: "The sync request was not valid." }, 400);
        }
        const keys = { gatewayKey, connectionKey };
        try {
          if (input.action === "health") {
            const response = await wooRequest("/products?per_page=1", keys);
            if (!response.ok) {
              const detail = await response.text();
              console.error(`WooCommerce health check [${response.status}]: ${detail}`);
              return json({ ok: false, error: `WooCommerce connection failed (${response.status}): ${detail}` }, 502);
            }
            return json({ ok: true });
          }
          if (input.action === "products") {
            const products = [];
            for (let page = 1; page <= 20; page += 1) {
              const response = await wooRequest(`/products?status=publish&per_page=100&page=${page}`, keys);
              if (!response.ok) {
                const detail = await response.text();
                console.error(`WooCommerce product sync [${response.status}]: ${detail}`);
                return json({ ok: false, error: `Product sync failed (${response.status}): ${detail}` }, 502);
              }
              const batch = await response.json() as WooProduct[];
              products.push(...batch);
              if (batch.length < 100) break;
            }
            const syncedAt = new Date().toISOString();
            const mapped = products.filter((product) => product.type === undefined || product.type === "simple").map((product) => ({
              id: `woo-${String(product.id)}`,
              wooId: Number(product.id),
              name: String(product.name ?? "Unnamed product"),
              sku: String(product.sku ?? ""),
              barcode: barcodeFromMeta(product.meta_data) || String(product.sku ?? ""),
              priceCents: Math.round(Number(product.price || product.regular_price || 0) * 100),
              stock: typeof product.stock_quantity === "number" ? product.stock_quantity : null,
              category: Array.isArray(product.categories) && product.categories[0] && typeof product.categories[0] === "object"
                ? String((product.categories[0] as { name?: unknown }).name ?? "General") : "General",
              updatedAt: syncedAt,
            })).filter((product) => Number.isInteger(product.wooId) && product.priceCents >= 0);
            return json({ ok: true, products: mapped, syncedAt });
          }
          const sale = input.sale;
          if (sale.lines.some((line) => line.wooId === null)) {
            return json({ ok: false, error: "This sale contains demo products. Sync the store catalog before reconciling it." }, 409);
          }
          const lookup = await wooRequest(`/orders?meta_key=_pos_sale_id&meta_value=${encodeURIComponent(sale.id)}&per_page=1`, keys);
          if (!lookup.ok) {
            const detail = await lookup.text();
            console.error(`WooCommerce order lookup [${lookup.status}]: ${detail}`);
            return json({ ok: false, error: `Could not check for an existing order (${lookup.status}): ${detail}` }, 502);
          }
          const existing = await lookup.json() as WooOrder[];
          const duplicate = existing.find((order) => Array.isArray(order.meta_data) && order.meta_data.some((entry) => {
            const meta = entry as { key?: unknown; value?: unknown };
            return meta.key === "_pos_sale_id" && meta.value === sale.id;
          }));
          if (duplicate) return json({ ok: true, wooOrderId: Number(duplicate.id), wooOrderNumber: String(duplicate.number ?? duplicate.id) });
          const created = await wooRequest("/orders", keys, {
            method: "POST",
            body: JSON.stringify({
              payment_method: "cod",
              payment_method_title: "Cash at till",
              set_paid: true,
              status: "completed",
              currency: sale.currency,
              date_created: sale.createdAt,
              meta_data: [
                { key: "_pos_sale_id", value: sale.id },
                { key: "pos_receipt_number", value: sale.receiptNo },
                { key: "pos_cashier", value: sale.cashierName },
                { key: "pos_tendered", value: money(sale.tenderedCents) },
                { key: "pos_change", value: money(sale.changeCents) },
              ],
              line_items: sale.lines.map((line) => ({
                product_id: line.wooId,
                quantity: line.quantity,
                subtotal: money(line.totalCents),
                total: money(line.totalCents),
              })),
            }),
          });
          if (!created.ok) {
            const detail = await created.text();
            console.error(`WooCommerce order creation [${created.status}]: ${detail}`);
            return json({ ok: false, error: `Order creation failed (${created.status}): ${detail}` }, 502);
          }
          const order = await created.json() as { id: number; number?: string };
          return json({ ok: true, wooOrderId: order.id, wooOrderNumber: order.number ?? String(order.id) });
        } catch (error) {
          console.error("POS sync failed", error);
          return json({ ok: false, error: "The store could not be reached. The sale remains safely queued on this till." }, 503);
        }
      },
    },
  },
});
