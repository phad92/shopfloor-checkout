import { useMemo, useState } from "react";
import { Boxes, CloudDownload, PackageCheck, RotateCw, Search } from "lucide-react";
import type { Currency, Product } from "@/lib/pos-types";
import { formatMoney } from "@/lib/pos-utils";

export function ProductsScreen({ products, currency, lastSync, syncing, onSync }: { products: Product[]; currency: Currency; lastSync: string | null; syncing: boolean; onSync: () => void }) {
  const [query, setQuery] = useState("");
  const visible = useMemo(() => products.filter((product) => `${product.name} ${product.sku} ${product.barcode} ${product.category}`.toLowerCase().includes(query.toLowerCase())), [products, query]);
  const stockValue = products.reduce((sum, product) => sum + (product.stock ?? 0) * product.priceCents, 0);
  const lowStock = products.filter((product) => product.stock !== null && product.stock < 10).length;
  const demo = products.some((product) => product.wooId === null);

  return (
    <div className="scrollbar-thin flex-1 overflow-y-auto p-4 sm:p-7">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-[11px] font-bold tracking-[0.16em] text-primary uppercase">Catalog</p><h1 className="mt-1 text-3xl font-extrabold tracking-[-0.04em]">Products</h1><p className="mt-2 text-sm text-muted-foreground">Your local catalog stays available for offline selling.</p></div><button className="pos-button-primary" onClick={onSync} disabled={syncing}><CloudDownload className={`size-4 ${syncing ? "animate-soft-pulse" : ""}`} />{syncing ? "Updating catalog…" : "Sync products"}</button></div>
        {demo && <div className="mt-5 rounded-2xl border border-warning/35 bg-warning/15 p-4 text-sm text-warning-foreground"><span className="font-bold">Demo catalog.</span> Connect WooCommerce and sync products before reconciling these sales with your store.</div>}
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="pos-card p-5"><div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><Boxes className="size-4 text-primary" />Active products</div><p className="mt-2 font-mono text-3xl font-semibold">{products.length}</p></div>
          <div className="pos-card p-5"><div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><PackageCheck className="size-4 text-primary" />Local stock value</div><p className="mt-2 font-mono text-3xl font-semibold tracking-[-0.05em]">{formatMoney(stockValue, currency)}</p></div>
          <div className="pos-card p-5"><div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><RotateCw className="size-4 text-primary" />Low stock</div><p className="mt-2 font-mono text-3xl font-semibold">{lowStock}</p></div>
        </div>
        <div className="pos-card mt-5 overflow-hidden">
          <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between"><div className="relative flex-1 sm:max-w-sm"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" /><input className="pos-input h-10 pl-10" placeholder="Search local catalog…" value={query} onChange={(event) => setQuery(event.target.value)} /></div><p className="text-xs text-muted-foreground">{lastSync ? `Store sync: ${new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(lastSync))}` : "Not synced with WooCommerce"}</p></div>
          <div className="hidden grid-cols-[1.5fr_0.8fr_0.8fr_0.6fr_0.6fr] gap-4 border-b bg-panel/60 px-5 py-3 text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase md:grid"><span>Product</span><span>SKU / barcode</span><span>Category</span><span>Price</span><span>Stock</span></div>
          <div>{visible.map((product) => <div key={product.id} className="grid grid-cols-2 gap-3 border-b px-5 py-4 text-xs last:border-0 hover:bg-muted/40 md:grid-cols-[1.5fr_0.8fr_0.8fr_0.6fr_0.6fr] md:items-center md:gap-4">
            <div className="flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-xl bg-secondary font-sans text-sm font-extrabold text-secondary-foreground">{product.name.slice(0, 1)}</span><span className="text-sm font-bold">{product.name}</span></div>
            <div className="text-right font-mono text-[11px] text-muted-foreground md:text-left"><span className="block">{product.sku || "—"}</span><span>{product.barcode || "—"}</span></div>
            <span className="text-muted-foreground">{product.category}</span><span className="text-right font-mono text-sm font-semibold md:text-left">{formatMoney(product.priceCents, currency)}</span><span className={product.stock !== null && product.stock < 10 ? "font-bold text-destructive" : "text-muted-foreground"}>{product.stock ?? "Unlimited"}</span>
          </div>)}</div>
        </div>
      </div>
    </div>
  );
}
