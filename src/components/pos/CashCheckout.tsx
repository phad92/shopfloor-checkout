import { useState } from "react";
import { Banknote, Check, Delete, X } from "lucide-react";
import type { Currency } from "@/lib/pos-types";
import { formatMoney } from "@/lib/pos-utils";

interface CashCheckoutProps {
  totalCents: number;
  currency: Currency;
  online: boolean;
  onClose: () => void;
  onComplete: (tenderedCents: number) => void;
}

export function CashCheckout({ totalCents, currency, online, onClose, onComplete }: CashCheckoutProps) {
  const [tendered, setTendered] = useState(totalCents);
  const [typing, setTyping] = useState(false);
  const change = Math.max(0, tendered - totalCents);
  const insufficient = tendered < totalCents;

  function press(key: string) {
    const current = typing ? tendered : 0;
    setTyping(true);
    if (key === "backspace") setTendered(Math.floor(current / 10));
    else {
      const digits = key === "00" ? 2 : 1;
      setTendered(Math.min(9_999_999, current * 10 ** digits + Number(key)));
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-nav/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="cash-title">
      <div className="grid max-h-[95vh] w-full max-w-3xl overflow-auto rounded-3xl bg-card shadow-lift md:grid-cols-[0.9fr_1.1fr]">
        <section className="bg-nav p-7 text-nav-foreground sm:p-9">
          <div className="flex items-center justify-between"><span className="flex size-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><Banknote className="size-5" /></span><button onClick={onClose} className="pos-icon-button text-nav-muted hover:bg-nav-foreground/10 hover:text-nav-foreground" aria-label="Close cash payment"><X className="size-5" /></button></div>
          <p className="mt-8 text-xs font-bold tracking-[0.16em] text-nav-muted uppercase">Cash checkout</p>
          <h2 id="cash-title" className="mt-2 text-2xl font-extrabold">Take payment</h2>
          <div className="mt-8 border-y border-nav-foreground/12 py-6"><p className="text-xs text-nav-muted">Amount due</p><p className="mt-1 font-mono text-4xl font-semibold tracking-[-0.06em]">{formatMoney(totalCents, currency)}</p></div>
          <div className="mt-6"><p className="text-xs text-nav-muted">Cash received</p><p className="mt-1 font-mono text-3xl font-semibold text-accent">{formatMoney(tendered, currency)}</p></div>
          <div className="mt-5 flex items-center justify-between rounded-2xl bg-nav-foreground/8 p-4"><span className="text-sm font-semibold">Change due</span><span className="font-mono text-2xl font-semibold">{formatMoney(change, currency)}</span></div>
          <p className="mt-6 text-xs leading-5 text-nav-muted">{online ? "The sale will be queued and synced to WooCommerce automatically." : "You’re offline. This sale stays on the till and syncs when the connection returns."}</p>
        </section>
        <section className="p-6 sm:p-8">
          <div className="grid grid-cols-4 gap-2">
            {[totalCents, 500, 1000, 2000, 5000, 10000].filter((value, index, all) => all.indexOf(value) === index && value >= totalCents).slice(0, 4).map((value) => <button key={value} onClick={() => { setTendered(value); setTyping(true); }} className="h-10 rounded-xl bg-secondary px-2 font-mono text-xs font-semibold text-secondary-foreground transition hover:bg-accent">{value === totalCents ? "Exact" : formatMoney(value, currency)}</button>)}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            {["1","2","3","4","5","6","7","8","9"].map((key) => <button key={key} className="pos-key h-16" onClick={() => press(key)}>{key}</button>)}
            <button className="pos-key h-16" onClick={() => press("00")}>00</button>
            <button className="pos-key h-16" onClick={() => press("0")}>0</button>
            <button className="pos-key h-16 text-muted-foreground" onClick={() => press("backspace")} aria-label="Delete digit"><Delete className="size-5" /></button>
          </div>
          {insufficient && <p className="mt-4 text-center text-xs font-semibold text-destructive">Cash received must cover the total.</p>}
          <button className="pos-button-accent mt-5 h-14 w-full text-base" disabled={insufficient} onClick={() => onComplete(tendered)}><Check className="size-5" />Complete {formatMoney(totalCents, currency)} sale</button>
          <button className="pos-button-ghost mt-2 w-full" onClick={onClose}>Back to sale</button>
        </section>
      </div>
    </div>
  );
}
