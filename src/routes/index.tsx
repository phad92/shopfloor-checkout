import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BadgeDollarSign, Cloud, CloudOff, Lock, Package, ReceiptText, Settings, ShoppingCart, Store, Wifi, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { CashCheckout } from "@/components/pos/CashCheckout";
import { PinScreen } from "@/components/pos/PinScreen";
import { ProductsScreen } from "@/components/pos/ProductsScreen";
import { ReceiptModal } from "@/components/pos/ReceiptModal";
import { SalesScreen } from "@/components/pos/SalesScreen";
import { SellScreen } from "@/components/pos/SellScreen";
import { SettingsScreen } from "@/components/pos/SettingsScreen";
import { hashPin, validatePin, verifyPin } from "@/lib/pos-auth";
import { createDemoProducts, usePosDatabase } from "@/lib/pos-data";
import { checkStoreConnection, pullStoreProducts, pushCashSale } from "@/lib/pos-sync";
import type { Cashier, PosView, Sale } from "@/lib/pos-types";
import { cartTotal, createReceiptNumber, nextSaleAfterCheckout, toSaleLines } from "@/lib/pos-utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FadronPOS — Offline-ready shop till" },
      { name: "description", content: "A fast, offline-ready point of sale with barcode scanning, cash checkout, receipt printing, and WooCommerce reconciliation." },
      { property: "og:title", content: "FadronPOS — Offline-ready shop till" },
      { property: "og:description", content: "Scan, sell, print, and reconcile every cash sale—even when the internet goes down." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PosApp,
});

const navigation: Array<{ id: PosView; label: string; icon: typeof ShoppingCart }> = [
  { id: "sell", label: "Sell", icon: ShoppingCart },
  { id: "sales", label: "Sales & sync", icon: ReceiptText },
  { id: "products", label: "Products", icon: Package },
  { id: "settings", label: "Settings", icon: Settings },
];

function PosApp() {
  const { database, ready, update } = usePosDatabase();
  const [cashier, setCashier] = useState<Cashier | null>(null);
  const [view, setView] = useState<PosView>("sell");
  const [cart, setCart] = useState<Array<{ productId: string; quantity: number }>>([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [productSyncing, setProductSyncing] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const syncLock = useRef(false);
  const pendingCount = database.sales.filter((sale) => sale.status === "pending").length;

  const reconcileSale = useCallback(async (sale: Sale): Promise<boolean> => {
    update((current) => ({ ...current, sales: current.sales.map((item) => item.id === sale.id ? { ...item, syncAttempts: item.syncAttempts + 1, lastSyncAttemptAt: new Date().toISOString(), syncError: null } : item) }));
    try {
      const result = await pushCashSale(database.settings, sale);
      update((current) => ({ ...current, sales: current.sales.map((item) => item.id === sale.id ? { ...item, status: "synced", wooOrderId: result.wooOrderId, wooOrderNumber: result.wooOrderNumber, syncError: null } : item) }));
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : "The store could not be reached.";
      update((current) => ({ ...current, sales: current.sales.map((item) => item.id === sale.id ? { ...item, syncError: message } : item) }));
      return false;
    }
  }, [database.settings, update]);

  const syncAll = useCallback(async (manual = false) => {
    if (syncLock.current) return;
    const pending = database.sales.filter((sale) => sale.status === "pending");
    if (!pending.length) {
      if (manual) toast.success("All cash sales are already reconciled.");
      return;
    }
    if (!database.settings.tillKey) {
      if (manual) toast.error("Add the till sync key in Settings before syncing.");
      return;
    }
    syncLock.current = true;
    setSyncing(true);
    let synced = 0;
    for (const sale of pending) {
      if (await reconcileSale(sale)) synced += 1;
      else break;
    }
    setSyncing(false);
    syncLock.current = false;
    if (manual) {
      if (synced === pending.length) toast.success(`${synced} ${synced === 1 ? "sale" : "sales"} reconciled with WooCommerce.`);
      else toast.error(`${synced} of ${pending.length} sales synced. The rest remain safely queued.`);
    } else if (synced > 0) toast.success(`${synced} offline ${synced === 1 ? "sale" : "sales"} reconciled.`);
  }, [database.sales, database.settings.tillKey, reconcileSale]);

  useEffect(() => {
    setOnline(navigator.onLine);
    const handleOnline = () => { setOnline(true); void syncAll(false); };
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    const timer = window.setInterval(() => { if (navigator.onLine) void syncAll(false); }, 30_000);
    return () => { window.removeEventListener("online", handleOnline); window.removeEventListener("offline", handleOffline); window.clearInterval(timer); };
  }, [syncAll]);

  async function setup(shopName: string, name: string, pin: string) {
    const pinError = validatePin(pin);
    if (pinError) throw new Error(pinError);
    const { hash, salt } = await hashPin(pin);
    const admin: Cashier = { id: crypto.randomUUID(), name: name.trim(), pinHash: hash, pinSalt: salt, role: "admin", active: true, createdAt: new Date().toISOString() };
    update((current) => ({ ...current, settings: { ...current.settings, shopName: shopName.trim() }, cashiers: [admin], products: createDemoProducts() }));
    setCashier(admin);
  }

  async function login(selected: Cashier, pin: string): Promise<boolean> {
    const valid = await verifyPin(pin, selected.pinHash, selected.pinSalt);
    if (valid) { setCashier(selected); setView("sell"); }
    return valid;
  }

  function completeSale(tenderedCents: number) {
    if (!cashier || !cart.length) return;
    const lines = toSaleLines(cart, database.products);
    const totalCents = cartTotal(cart, database.products);
    const sale: Sale = {
      id: crypto.randomUUID(),
      receiptNo: createReceiptNumber(database.nextReceiptNumber),
      cashierId: cashier.id,
      cashierName: cashier.name,
      createdAt: new Date().toISOString(),
      currency: database.settings.currency,
      lines,
      totalCents,
      tenderedCents,
      changeCents: tenderedCents - totalCents,
      status: "pending",
      wooOrderId: null,
      wooOrderNumber: null,
      syncAttempts: 0,
      lastSyncAttemptAt: null,
      syncError: null,
    };
    update((current) => ({ ...current, sales: [sale, ...current.sales], products: nextSaleAfterCheckout(sale, current.products), nextReceiptNumber: current.nextReceiptNumber + 1 }));
    setCheckoutOpen(false);
    setCart([]);
    setReceiptSale(sale);
    if (online && database.settings.tillKey) void reconcileSale(sale);
  }

  async function syncProducts() {
    setProductSyncing(true);
    try {
      const result = await pullStoreProducts(database.settings);
      update((current) => ({ ...current, products: result.products, lastProductSyncAt: result.syncedAt }));
      toast.success(`${result.products.length} WooCommerce products saved for offline selling.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Product sync failed.");
    } finally { setProductSyncing(false); }
  }

  async function testConnection(syncUrl: string, tillKey: string) {
    setTestingConnection(true);
    try { toast.success(await checkStoreConnection({ ...database.settings, syncUrl: syncUrl.trim(), tillKey: tillKey.trim() })); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Connection test failed."); }
    finally { setTestingConnection(false); }
  }

  if (!ready) return <div className="flex min-h-screen items-center justify-center bg-nav text-nav-foreground"><div className="text-center"><Store className="mx-auto size-8 animate-soft-pulse text-accent" /><p className="mt-4 text-sm font-semibold">Opening FadronPOS…</p></div></div>;
  if (!cashier) return <PinScreen cashiers={database.cashiers} onSetup={setup} onLogin={login} />;

  const currentReceipt = receiptSale ? database.sales.find((sale) => sale.id === receiptSale.id) ?? receiptSale : null;
  const visibleNavigation = navigation.filter((item) => item.id !== "settings" || cashier.role === "admin");

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <aside className="hidden w-56 shrink-0 flex-col bg-nav p-4 text-nav-foreground md:flex">
        <div className="flex items-center gap-3 px-2 py-3"><span className="flex size-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><Store className="size-5" /></span><div><p className="text-lg font-extrabold tracking-[-0.04em]">FadronPOS</p><p className="text-[9px] font-bold tracking-[0.18em] text-nav-muted uppercase">Shop register</p></div></div>
        <nav className="mt-8 space-y-1.5" aria-label="Till navigation">{visibleNavigation.map((item) => <button key={item.id} className={`nav-item ${view === item.id ? "nav-item-active" : ""}`} onClick={() => setView(item.id)}><item.icon className="size-[18px]" /><span className="flex-1 text-left">{item.label}</span>{item.id === "sales" && pendingCount > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-accent font-mono text-[10px] font-bold text-accent-foreground">{pendingCount}</span>}</button>)}</nav>
        <div className="mt-auto">
          <div className="mb-3 rounded-2xl bg-nav-foreground/6 p-3"><div className="flex items-center gap-2 text-xs font-semibold">{online ? <Cloud className="size-4 text-accent" /> : <CloudOff className="size-4 text-warning" />}{online ? "Internet available" : "Working offline"}</div><p className="mt-1.5 text-[10px] leading-4 text-nav-muted">{pendingCount ? `${pendingCount} ${pendingCount === 1 ? "sale" : "sales"} waiting to sync` : "All sales reconciled"}</p></div>
          <div className="flex items-center gap-2 rounded-2xl p-2"><span className="flex size-9 items-center justify-center rounded-xl bg-nav-foreground/10 text-xs font-bold">{cashier.name.slice(0, 1).toUpperCase()}</span><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{cashier.name}</p><p className="text-[10px] text-nav-muted capitalize">{cashier.role}</p></div><button className="pos-icon-button size-9 text-nav-muted hover:bg-nav-foreground/10 hover:text-nav-foreground" onClick={() => { setCashier(null); setCart([]); setView("sell"); }} aria-label="Lock till"><Lock className="size-4" /></button></div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between border-b bg-card px-4 sm:px-6">
          <div className="flex items-center gap-2 md:hidden"><Store className="size-5 text-primary" /><span className="font-extrabold tracking-[-0.03em]">FadronPOS</span></div>
          <div className="hidden items-center gap-2 text-xs font-semibold text-muted-foreground md:flex"><BadgeDollarSign className="size-4 text-primary" />Cash only <span className="text-border">/</span> Register 01</div>
          <div className="flex items-center gap-3"><span className={`status-pill ${online ? "bg-success/10 text-success" : "bg-warning/25 text-warning-foreground"}`}>{online ? <Wifi className="size-3" /> : <WifiOff className="size-3" />}{online ? "Online" : "Offline"}</span><span className="hidden text-xs text-muted-foreground sm:inline">{cashier.name}</span><button className="pos-icon-button size-8 md:hidden" onClick={() => { setCashier(null); setCart([]); }} aria-label="Lock till"><Lock className="size-4" /></button></div>
        </header>
        <main className="flex min-h-0 flex-1 flex-col">
          {view === "sell" && <SellScreen products={database.products} cart={cart} currency={database.settings.currency} online={online} onCartChange={setCart} onCharge={() => setCheckoutOpen(true)} />}
          {view === "sales" && <SalesScreen sales={database.sales} currency={database.settings.currency} syncing={syncing} onSync={() => void syncAll(true)} onReprint={setReceiptSale} />}
          {view === "products" && <ProductsScreen products={database.products} currency={database.settings.currency} lastSync={database.lastProductSyncAt} syncing={productSyncing} onSync={() => void syncProducts()} />}
          {view === "settings" && cashier.role === "admin" && <SettingsScreen database={database} onUpdate={update} onTestConnection={testConnection} testingConnection={testingConnection} />}
        </main>
        <nav className="flex h-16 shrink-0 items-center justify-around border-t bg-card px-2 md:hidden" aria-label="Till navigation">{visibleNavigation.map((item) => <button key={item.id} className={`relative flex h-12 min-w-16 flex-col items-center justify-center gap-1 rounded-xl px-3 text-[10px] font-bold ${view === item.id ? "bg-secondary text-secondary-foreground" : "text-muted-foreground"}`} onClick={() => setView(item.id)}><item.icon className="size-4" />{item.label}{item.id === "sales" && pendingCount > 0 && <span className="absolute top-0 right-1 size-2 rounded-full bg-warning" />}</button>)}</nav>
      </div>
      {checkoutOpen && <CashCheckout totalCents={cartTotal(cart, database.products)} currency={database.settings.currency} online={online} onClose={() => setCheckoutOpen(false)} onComplete={completeSale} />}
      {currentReceipt && <ReceiptModal sale={currentReceipt} settings={database.settings} onDone={() => setReceiptSale(null)} />}
    </div>
  );
}
