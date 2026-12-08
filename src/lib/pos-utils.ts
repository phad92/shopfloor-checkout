import type { CartLine, Currency, Product, Sale, SaleLine } from "./pos-types";

export const DEFAULT_SYNC_URL =
  "https://project--02b6fe81-39f7-458d-9fe5-a7fa230f9143.lovable.app";

export function formatMoney(cents: number, currency: Currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

export function cartTotal(lines: CartLine[], products: Product[]): number {
  return lines.reduce((total, line) => {
    const product = products.find((item) => item.id === line.productId);
    return total + (product ? product.priceCents * line.quantity : 0);
  }, 0);
}

export function toSaleLines(lines: CartLine[], products: Product[]): SaleLine[] {
  return lines.flatMap((line) => {
    const product = products.find((item) => item.id === line.productId);
    if (!product) return [];
    return [
      {
        productId: product.id,
        wooId: product.wooId,
        name: product.name,
        sku: product.sku,
        quantity: line.quantity,
        unitPriceCents: product.priceCents,
        totalCents: product.priceCents * line.quantity,
      },
    ];
  });
}

export function createReceiptNumber(next: number, now = new Date()): string {
  const date = now.toISOString().slice(2, 10).replaceAll("-", "");
  return `FP-${date}-${String(next).padStart(4, "0")}`;
}

export function nextSaleAfterCheckout(
  sale: Sale,
  products: Product[],
): Product[] {
  return products.map((product) => {
    const sold = sale.lines.find((line) => line.productId === product.id);
    if (!sold || product.stock === null) return product;
    return { ...product, stock: Math.max(0, product.stock - sold.quantity) };
  });
}

export function canAddProduct(product: Product, lines: CartLine[]): boolean {
  if (product.stock === null) return true;
  const inCart = lines.find((line) => line.productId === product.id)?.quantity ?? 0;
  return inCart < product.stock;
}

export function findBarcodeProduct(products: Product[], code: string): Product | undefined {
  const normalized = code.trim().toLowerCase();
  return products.find(
    (product) =>
      product.barcode.toLowerCase() === normalized || product.sku.toLowerCase() === normalized,
  );
}

export function pendingSales(sales: Sale[]): Sale[] {
  return sales.filter((sale) => sale.status === "pending");
}

export function formatReceiptDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}
