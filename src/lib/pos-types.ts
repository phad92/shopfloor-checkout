export type Currency = "USD" | "GBP" | "EUR" | "CAD";
export type PosView = "sell" | "sales" | "products" | "settings";

export interface Product {
  id: string;
  wooId: number | null;
  name: string;
  sku: string;
  barcode: string;
  priceCents: number;
  stock: number | null;
  category: string;
  updatedAt: string;
}

export interface CartLine {
  productId: string;
  quantity: number;
}

export interface SaleLine {
  productId: string;
  wooId: number | null;
  name: string;
  sku: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
}

export interface Sale {
  id: string;
  receiptNo: string;
  cashierId: string;
  cashierName: string;
  createdAt: string;
  currency: Currency;
  lines: SaleLine[];
  totalCents: number;
  tenderedCents: number;
  changeCents: number;
  status: "pending" | "synced";
  wooOrderId: number | null;
  wooOrderNumber: string | null;
  syncAttempts: number;
  lastSyncAttemptAt: string | null;
  syncError: string | null;
}

export interface Cashier {
  id: string;
  name: string;
  pinHash: string;
  pinSalt: string;
  role: "admin" | "cashier";
  active: boolean;
  createdAt: string;
}

export interface PosSettings {
  shopName: string;
  currency: Currency;
  syncUrl: string;
  tillKey: string;
  printerName: string;
  drawerEnabled: boolean;
  reduceStock: boolean;
}

export interface PosDatabase {
  version: 1;
  cashiers: Cashier[];
  products: Product[];
  sales: Sale[];
  settings: PosSettings;
  lastProductSyncAt: string | null;
  nextReceiptNumber: number;
}

export interface ReceiptPayload {
  shopName: string;
  receiptNo: string;
  createdAt: string;
  cashierName: string;
  currency: Currency;
  lines: SaleLine[];
  totalCents: number;
  tenderedCents: number;
  changeCents: number;
}

export interface DesktopBridge {
  isDesktop: true;
  listPrinters: () => Promise<Array<{ name: string; isDefault: boolean }>>;
  printReceipt: (input: {
    printerName: string;
    receipt: ReceiptPayload;
    openDrawer: boolean;
  }) => Promise<{ ok: true }>;
  openDrawer: (printerName: string) => Promise<{ ok: true }>;
}

declare global {
  interface Window {
    posDesktop?: DesktopBridge;
  }
}
