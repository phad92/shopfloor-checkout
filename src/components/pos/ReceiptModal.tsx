import { useState } from "react";
import { useHydrated } from "@tanstack/react-router";
import { Check, Printer, RotateCw } from "lucide-react";
import { toast } from "sonner";
import type { PosSettings, Sale } from "@/lib/pos-types";
import { formatMoney, formatReceiptDate } from "@/lib/pos-utils";

export function ReceiptModal({ sale, settings, onDone }: { sale: Sale; settings: PosSettings; onDone: () => void }) {
  const [printing, setPrinting] = useState(false);
  const [printed, setPrinted] = useState(false);
  const hydrated = useHydrated();
  const isDesktop = hydrated && Boolean(window.posDesktop?.isDesktop);

  async function print() {
    setPrinting(true);
    try {
      if (window.posDesktop?.isDesktop) {
        if (!settings.printerName) throw new Error("Choose a receipt printer in Settings first.");
        await window.posDesktop.printReceipt({ printerName: settings.printerName, receipt: { ...sale, shopName: settings.shopName }, openDrawer: settings.drawerEnabled });
      } else {
        window.print();
      }
      setPrinted(true);
      toast.success(settings.drawerEnabled && window.posDesktop ? "Receipt sent and drawer opened." : "Receipt sent to the printer.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not print the receipt.");
    } finally {
      setPrinting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-nav/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="receipt-title">
      <div className="w-full max-w-md animate-enter-up rounded-3xl bg-panel p-5 shadow-lift sm:p-7">
        <div className="text-center"><span className="mx-auto flex size-14 items-center justify-center rounded-full bg-success text-success-foreground"><Check className="size-7" strokeWidth={3} /></span><h2 id="receipt-title" className="mt-4 text-2xl font-extrabold tracking-[-0.04em]">Sale complete</h2><p className="mt-1 text-sm text-muted-foreground">{sale.receiptNo} · Saved on this till</p></div>
        <div className="print-receipt receipt-paper mx-auto mt-6 max-w-xs bg-card p-6 font-mono text-[11px] leading-5 text-card-foreground shadow-soft">
          <div className="text-center"><p className="font-sans text-lg font-extrabold tracking-[-0.03em]">{settings.shopName}</p><p className="mt-1">CASH RECEIPT</p></div>
          <div className="my-4 border-t border-dashed" />
          <p>{sale.receiptNo}</p><p>{formatReceiptDate(sale.createdAt)}</p><p>Cashier: {sale.cashierName}</p>
          <div className="my-4 border-t border-dashed" />
          {sale.lines.map((line) => <div key={`${line.productId}-${line.name}`} className="mb-3"><p>{line.name}</p><div className="flex justify-between"><span>{line.quantity} × {formatMoney(line.unitPriceCents, sale.currency)}</span><span>{formatMoney(line.totalCents, sale.currency)}</span></div></div>)}
          <div className="my-4 border-t border-dashed" />
          <div className="flex justify-between text-sm font-bold"><span>TOTAL</span><span>{formatMoney(sale.totalCents, sale.currency)}</span></div>
          <div className="mt-2 flex justify-between"><span>Cash</span><span>{formatMoney(sale.tenderedCents, sale.currency)}</span></div>
          <div className="flex justify-between"><span>Change</span><span>{formatMoney(sale.changeCents, sale.currency)}</span></div>
          <div className="my-4 border-t border-dashed" />
          <p className="text-center">Thank you for shopping with us.</p><p className="mt-1 text-center text-[9px]">{sale.status === "synced" ? `WooCommerce order #${sale.wooOrderNumber}` : "Stored offline · Sync pending"}</p>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button className="pos-button-secondary" onClick={print} disabled={printing}>{printing ? <RotateCw className="size-4 animate-spin" /> : <Printer className="size-4" />}{printing ? "Printing…" : printed ? "Print again" : "Print receipt"}</button>
          <button className="pos-button-primary" onClick={onDone}>Next sale</button>
        </div>
        {!isDesktop && <p className="mt-4 text-center text-[11px] text-muted-foreground">In the Windows app, printing also triggers the connected cash drawer.</p>}
      </div>
    </div>
  );
}
