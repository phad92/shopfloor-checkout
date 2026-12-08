import { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, CloudUpload, Printer, ReceiptText, RotateCw, Search, TriangleAlert } from "lucide-react";
import type { Currency, Sale } from "@/lib/pos-types";
import { formatMoney, formatReceiptDate } from "@/lib/pos-utils";

interface SalesScreenProps {
  sales: Sale[];
  currency: Currency;
  syncing: boolean;
  onSync: () => void;
  onReprint: (sale: Sale) => void;
}

export function SalesScreen({ sales, currency, syncing, onSync, onReprint }: SalesScreenProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "pending" | "synced">("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const today = new Date().toDateString();
  const todaySales = sales.filter((sale) => new Date(sale.createdAt).toDateString() === today);
  const todayTotal = todaySales.reduce((sum, sale) => sum + sale.totalCents, 0);
  const pending = sales.filter((sale) => sale.status === "pending");
  const visible = useMemo(() => sales.filter((sale) => {
    const matchesFilter = filter === "all" || sale.status === filter;
    const needle = query.toLowerCase();
    return matchesFilter && (!needle || `${sale.receiptNo} ${sale.cashierName} ${sale.wooOrderNumber ?? ""}`.toLowerCase().includes(needle));
  }), [sales, filter, query]);

  return (
    <div className="scrollbar-thin flex-1 overflow-y-auto p-4 sm:p-7">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-[11px] font-bold tracking-[0.16em] text-primary uppercase">Reconciliation</p><h1 className="mt-1 text-3xl font-extrabold tracking-[-0.04em]">Sales & sync</h1><p className="mt-2 text-sm text-muted-foreground">Every cash sale is saved locally before it leaves the till.</p></div>
          <button className="pos-button-primary" onClick={onSync} disabled={syncing || pending.length === 0}><CloudUpload className={`size-4 ${syncing ? "animate-soft-pulse" : ""}`} />{syncing ? "Syncing sales…" : `Sync pending (${pending.length})`}</button>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="pos-card p-5"><p className="text-xs font-semibold text-muted-foreground">Today’s cash sales</p><p className="mt-2 font-mono text-3xl font-semibold tracking-[-0.06em]">{formatMoney(todayTotal, currency)}</p><p className="mt-2 text-xs text-muted-foreground">{todaySales.length} completed {todaySales.length === 1 ? "sale" : "sales"}</p></div>
          <div className="pos-card p-5"><p className="text-xs font-semibold text-muted-foreground">Waiting to sync</p><p className={`mt-2 font-mono text-3xl font-semibold tracking-[-0.06em] ${pending.length ? "text-warning" : ""}`}>{pending.length}</p><p className="mt-2 text-xs text-muted-foreground">Safely stored on this till</p></div>
          <div className="pos-card p-5"><p className="text-xs font-semibold text-muted-foreground">Reconciled</p><p className="mt-2 font-mono text-3xl font-semibold tracking-[-0.06em] text-success">{sales.length - pending.length}</p><p className="mt-2 text-xs text-muted-foreground">Confirmed WooCommerce orders</p></div>
        </div>
        {pending.length > 0 && <div className="mt-5 flex items-start gap-3 rounded-2xl border border-warning/35 bg-warning/15 p-4 text-sm text-warning-foreground"><TriangleAlert className="mt-0.5 size-4 shrink-0" /><p><span className="font-bold">No action is lost.</span> Pending sales retry automatically when the internet and store connection are available.</p></div>}
        <div className="pos-card mt-5 overflow-hidden">
          <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" /><input className="pos-input h-10 pl-10" placeholder="Receipt, cashier or order…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
            <div className="flex rounded-xl bg-muted p-1">{(["all", "pending", "synced"] as const).map((item) => <button key={item} onClick={() => setFilter(item)} className={`h-8 rounded-lg px-3 text-xs font-bold capitalize transition ${filter === item ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}>{item}</button>)}</div>
          </div>
          <div className="hidden grid-cols-[1.1fr_1.3fr_1fr_0.8fr_0.8fr_24px] gap-4 border-b bg-panel/60 px-5 py-3 text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase md:grid"><span>Receipt</span><span>Date & cashier</span><span>Items</span><span>Total</span><span>Status</span><span /></div>
          <div>
            {visible.map((sale) => <div key={sale.id} className="border-b last:border-0">
              <button className="grid w-full grid-cols-2 gap-3 px-5 py-4 text-left transition hover:bg-muted/50 md:grid-cols-[1.1fr_1.3fr_1fr_0.8fr_0.8fr_24px] md:items-center md:gap-4" onClick={() => setExpanded(expanded === sale.id ? null : sale.id)}>
                <span className="font-mono text-xs font-semibold">{sale.receiptNo}</span>
                <span className="text-right text-xs md:text-left"><span className="block font-semibold">{formatReceiptDate(sale.createdAt)}</span><span className="mt-0.5 block text-muted-foreground">{sale.cashierName}</span></span>
                <span className="text-xs text-muted-foreground">{sale.lines.reduce((sum, line) => sum + line.quantity, 0)} items</span>
                <span className="text-right font-mono text-sm font-semibold md:text-left">{formatMoney(sale.totalCents, currency)}</span>
                <span>{sale.status === "synced" ? <span className="status-pill bg-success/12 text-success"><CheckCircle2 className="size-3" />Synced</span> : <span className="status-pill bg-warning/25 text-warning-foreground"><RotateCw className="size-3" />Pending</span>}</span>
                <ChevronDown className={`hidden size-4 text-muted-foreground transition md:block ${expanded === sale.id ? "rotate-180" : ""}`} />
              </button>
              {expanded === sale.id && <div className="bg-panel/60 px-5 py-5 md:pl-[8%]">
                <div className="max-w-xl space-y-2">{sale.lines.map((line) => <div key={`${sale.id}-${line.productId}`} className="flex justify-between gap-4 text-xs"><span>{line.quantity} × {line.name}</span><span className="font-mono">{formatMoney(line.totalCents, sale.currency)}</span></div>)}</div>
                <div className="mt-4 flex max-w-xl items-center justify-between border-t pt-4 text-sm font-bold"><span>Cash {formatMoney(sale.tenderedCents, sale.currency)} · Change {formatMoney(sale.changeCents, sale.currency)}</span><span className="font-mono">{formatMoney(sale.totalCents, sale.currency)}</span></div>
                {sale.wooOrderNumber && <p className="mt-3 text-xs font-semibold text-success">WooCommerce order #{sale.wooOrderNumber}</p>}
                {sale.syncError && <p className="mt-3 rounded-lg bg-destructive/8 p-3 text-xs leading-5 text-destructive">{sale.syncError}</p>}
                <button className="pos-button-secondary mt-4 h-9 text-xs" onClick={() => onReprint(sale)}><Printer className="size-3.5" />View & print receipt</button>
              </div>}
            </div>)}
            {visible.length === 0 && <div className="flex min-h-64 flex-col items-center justify-center p-6 text-center"><ReceiptText className="mb-3 size-8 text-muted-foreground" /><p className="font-bold">No sales found</p><p className="mt-1 text-sm text-muted-foreground">Completed cash sales will appear here.</p></div>}
          </div>
        </div>
      </div>
    </div>
  );
}
