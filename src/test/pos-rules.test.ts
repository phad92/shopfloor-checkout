import { describe, expect, it } from "vitest";
import { validatePin } from "@/lib/pos-auth";
import type { Product, Sale } from "@/lib/pos-types";
import { canAddProduct, cartTotal, createReceiptNumber, findBarcodeProduct, nextSaleAfterCheckout, pendingSales } from "@/lib/pos-utils";

const product: Product = {
  id: "demo-MILK",
  wooId: 42,
  name: "Whole milk 1L",
  sku: "DAI-001",
  barcode: "850001002001",
  priceCents: 249,
  stock: 3,
  category: "Dairy",
  updatedAt: "2026-12-08T12:00:00.000Z",
};

const sale: Sale = {
  id: "9c5a0c94-98ed-4b5b-a6aa-c89b11d75c20",
  receiptNo: "FP-261208-0001",
  cashierId: "cashier-1",
  cashierName: "Alex",
  createdAt: "2026-12-08T12:00:00.000Z",
  currency: "USD",
  lines: [{ productId: product.id, wooId: 42, name: product.name, sku: product.sku, quantity: 2, unitPriceCents: 249, totalCents: 498 }],
  totalCents: 498,
  tenderedCents: 500,
  changeCents: 2,
  status: "pending",
  wooOrderId: null,
  wooOrderNumber: null,
  syncAttempts: 0,
  lastSyncAttemptAt: null,
  syncError: null,
};

describe("POS sale rules", () => {
  it("charges the exact US-dollar total in cents", () => {
    expect(cartTotal([{ productId: product.id, quantity: 2 }], [product])).toBe(498);
  });

  it("finds a product by its exact barcode", () => {
    expect(findBarcodeProduct([product], "850001002001")?.id).toBe(product.id);
    expect(findBarcodeProduct([product], "850001002002")).toBeUndefined();
  });

  it("does not sell beyond the available local stock", () => {
    expect(canAddProduct(product, [{ productId: product.id, quantity: 3 }])).toBe(false);
    expect(canAddProduct(product, [{ productId: product.id, quantity: 2 }])).toBe(true);
  });

  it("reduces local stock immediately after an offline cash sale", () => {
    expect(nextSaleAfterCheckout(sale, [product])[0]?.stock).toBe(1);
  });

  it("keeps an offline cash sale pending until WooCommerce confirms it", () => {
    expect(pendingSales([sale])).toHaveLength(1);
    expect(pendingSales([{ ...sale, status: "synced", wooOrderId: 1001 }])).toHaveLength(0);
  });

  it("uses sequential FadronPOS receipt numbers", () => {
    expect(createReceiptNumber(7, new Date("2026-12-08T12:00:00.000Z"))).toBe("FP-261208-0007");
  });
});

describe("Offline cashier PIN rules", () => {
  it("requires exactly six digits", () => {
    expect(validatePin("4839")).toBe("Use exactly 6 digits for the PIN.");
    expect(validatePin("483927")).toBeNull();
  });

  it("rejects a trivially guessable repeated PIN", () => {
    expect(validatePin("111111")).toBe("Choose a PIN that is not six repeated digits.");
  });
});
