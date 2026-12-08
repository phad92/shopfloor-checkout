import { useEffect, useMemo, useRef, useState } from "react";
import { Barcode, Minus, Plus, Search, ShoppingBag, Trash2, WifiOff, X } from "lucide-react";
import { toast } from "sonner";
import type { CartLine, Currency, Product } from "@/lib/pos-types";
import { canAddProduct, cartTotal, findBarcodeProduct, formatMoney } from "@/lib/pos-utils";

const categoryStyles: Record<string, string> = {
  Bakery: "bg-category-bakery",
  Dairy: "bg-category-dairy",
  Pantry: "bg-category-pantry",
  Drinks: "bg-category-drinks",
  Snacks: "bg-category-snacks",
  Produce: "bg-category-produce",
};

interface SellScreenProps {
  products: Product[];
  cart: CartLine[];
  currency: Currency;
  online: boolean;
  onCartChange: (cart: CartLine[]) => void;
  onCharge: () => void;
}

export function SellScreen({ products, cart, currency, online, onCartChange, onCharge }: SellScreenProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const scanner = useRef("");
  const scannerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const categories = useMemo(() => ["All", ...Array.from(new Set(products.map((product) => product.category))).sort()], [products]);
  const visible = useMemo(() => products.filter((product) => {
    const matchesCategory = category === "All" || product.category === category;
    const needle = query.trim().toLowerCase();
    const matchesQuery = !needle || `${product.name} ${product.sku} ${product.barcode}`.toLowerCase().includes(needle);
    return matchesCategory && matchesQuery;
  }), [products, query, category]);

  function add(product: Product) {
    if (!canAddProduct(product, cart)) {
      toast.error(product.stock === 0 ? `${product.name} is out of stock.` : `Only ${product.stock} available.`);
      return;
    }
    const existing = cart.find((line) => line.productId === product.id);
    onCartChange(existing
      ? cart.map((line) => line.productId === product.id ? { ...line, quantity: line.quantity + 1 } : line)
      : [...cart, { productId: product.id, quantity: 1 }]);
  }

  function scan(code: string): boolean {
    const product = findBarcodeProduct(products, code);
    if (!product) {
      toast.error(`No product found for “${code}”.`);
      return false;
    }
    add(product);
    setQuery("");
    setCategory("All");
    return true;
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.matches("input, textarea, select") || target?.isContentEditable) return;
      if (event.key === "Enter") {
        if (scanner.current.length >= 3) scan(scanner.current);
        scanner.current = "";
      } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        scanner.current += event.key;
        if (scannerTimer.current) clearTimeout(scannerTimer.current);
        scannerTimer.current = setTimeout(() => { scanner.current = ""; }, 1200);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const total = cartTotal(cart, products);
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col xl:flex-row">
      <section className="flex min-h-0 flex-1 flex-col p-4 sm:p-6">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold tracking-[0.16em] text-primary uppercase">Register 01</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-[-0.04em] sm:text-3xl">New sale</h1>
          </div>
          <div className="hidden items-center gap-2 text-xs font-semibold text-muted-foreground sm:flex"><Barcode className="size-4" /> Scanner ready</div>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
          <input
            className="pos-input h-14 pr-32 pl-12 text-base shadow-soft"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && query.trim()) {
                event.preventDefault();
                if (!scan(query) && visible.length === 1 && visible[0]) add(visible[0]);
              }
            }}
            placeholder="Scan barcode or search products…"
            aria-label="Scan barcode or search products"
            autoFocus
          />
          <kbd className="pointer-events-none absolute top-1/2 right-4 hidden -translate-y-1/2 rounded-lg border bg-muted px-2.5 py-1 font-mono text-[10px] text-muted-foreground sm:block">SCAN + ENTER</kbd>
        </div>
        <div className="scrollbar-thin mt-4 flex gap-2 overflow-x-auto pb-1">
          {categories.map((item) => <button key={item} onClick={() => setCategory(item)} className={`h-9 shrink-0 rounded-full px-4 text-xs font-bold transition ${category === item ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground hover:text-foreground"}`}>{item}</button>)}
        </div>
        <div className="scrollbar-thin mt-4 grid min-h-0 flex-1 grid-cols-2 content-start gap-3 overflow-y-auto pb-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          {visible.map((product, index) => {
            const inCart = cart.find((line) => line.productId === product.id)?.quantity ?? 0;
            const unavailable = !canAddProduct(product, cart);
            return (
              <button key={product.id} onClick={() => add(product)} disabled={unavailable} className="group pos-card relative min-h-40 overflow-hidden p-4 text-left transition-all duration-200 hover:-translate-y-1 hover:border-ring hover:shadow-lift disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0" style={{ animationDelay: `${Math.min(index * 25, 250)}ms` }}>
                <div className={`mb-5 flex size-11 items-center justify-center rounded-2xl text-lg font-extrabold text-foreground/75 ${categoryStyles[product.category] ?? "bg-secondary"}`}>{product.name.slice(0, 1)}</div>
                <div className="line-clamp-2 min-h-10 text-sm leading-5 font-bold">{product.name}</div>
                <div className="mt-2 font-mono text-[10px] text-muted-foreground">{product.sku}</div>
                <div className="mt-3 flex items-end justify-between gap-2">
                  <span className="font-mono text-base font-semibold tracking-[-0.04em]">{formatMoney(product.priceCents, currency)}</span>
                  <span className={`text-[10px] font-semibold ${product.stock !== null && product.stock < 10 ? "text-destructive" : "text-muted-foreground"}`}>{product.stock === null ? "In stock" : `${product.stock} left`}</span>
                </div>
                {inCart > 0 && <span className="absolute top-3 right-3 flex size-6 items-center justify-center rounded-full bg-primary font-mono text-[11px] font-bold text-primary-foreground">{inCart}</span>}
              </button>
            );
          })}
          {visible.length === 0 && <div className="col-span-full flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed text-center"><Search className="mb-3 size-7 text-muted-foreground" /><p className="font-bold">No matching products</p><p className="mt-1 text-sm text-muted-foreground">Try a product name, SKU, or barcode.</p></div>}
        </div>
      </section>
      <aside className="flex max-h-[55vh] w-full shrink-0 flex-col border-t bg-card shadow-soft xl:max-h-none xl:w-[390px] xl:border-t-0 xl:border-l">
        <div className="flex h-16 items-center justify-between border-b px-5">
          <div className="flex items-center gap-2.5"><ShoppingBag className="size-5 text-primary" /><h2 className="font-extrabold">Current sale</h2><span className="rounded-full bg-secondary px-2 py-0.5 font-mono text-[10px] font-bold text-secondary-foreground">{itemCount}</span></div>
          {cart.length > 0 && <button className="pos-icon-button" onClick={() => onCartChange([])} aria-label="Clear sale"><Trash2 className="size-4" /></button>}
        </div>
        <div className="scrollbar-thin min-h-28 flex-1 overflow-y-auto px-5">
          {cart.length === 0 ? (
            <div className="flex h-full min-h-44 flex-col items-center justify-center text-center">
              <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground"><ShoppingBag className="size-6" /></span>
              <p className="text-sm font-bold">Your sale is empty</p><p className="mt-1 max-w-52 text-xs leading-5 text-muted-foreground">Tap a product or scan a barcode to start.</p>
            </div>
          ) : cart.map((line) => {
            const product = products.find((item) => item.id === line.productId);
            if (!product) return null;
            return <div key={line.productId} className="border-b py-4 last:border-0">
              <div className="flex items-start gap-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{product.name}</p><p className="mt-1 font-mono text-[11px] text-muted-foreground">{formatMoney(product.priceCents, currency)} each</p></div><p className="font-mono text-sm font-semibold">{formatMoney(product.priceCents * line.quantity, currency)}</p></div>
              <div className="mt-3 flex items-center justify-between">
                <div className="flex items-center rounded-xl border bg-background p-1">
                  <button className="pos-icon-button size-8" aria-label={`Decrease ${product.name}`} onClick={() => onCartChange(line.quantity === 1 ? cart.filter((item) => item.productId !== line.productId) : cart.map((item) => item.productId === line.productId ? { ...item, quantity: item.quantity - 1 } : item))}><Minus className="size-3.5" /></button>
                  <span className="w-9 text-center font-mono text-sm font-semibold">{line.quantity}</span>
                  <button className="pos-icon-button size-8" aria-label={`Increase ${product.name}`} disabled={!canAddProduct(product, cart)} onClick={() => add(product)}><Plus className="size-3.5" /></button>
                </div>
                <button className="pos-icon-button size-8" aria-label={`Remove ${product.name}`} onClick={() => onCartChange(cart.filter((item) => item.productId !== line.productId))}><X className="size-4" /></button>
              </div>
            </div>;
          })}
        </div>
        <div className="border-t bg-panel/60 p-5">
          {!online && <div className="mb-4 flex items-center gap-2 rounded-xl bg-warning/25 px-3 py-2 text-[11px] font-semibold text-warning-foreground"><WifiOff className="size-3.5" /> Offline — sale will be queued for sync</div>}
          <div className="flex items-center justify-between text-sm text-muted-foreground"><span>Subtotal</span><span className="font-mono">{formatMoney(total, currency)}</span></div>
          <div className="mt-2 flex items-end justify-between"><span className="text-base font-bold">Total</span><span className="font-mono text-3xl font-semibold tracking-[-0.06em]">{formatMoney(total, currency)}</span></div>
          <button className="pos-button-accent mt-5 h-14 w-full text-base" disabled={cart.length === 0} onClick={onCharge}>Charge {formatMoney(total, currency)}</button>
          <p className="mt-3 text-center text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">Cash payment · Receipt prints after sale</p>
        </div>
      </aside>
    </div>
  );
}
