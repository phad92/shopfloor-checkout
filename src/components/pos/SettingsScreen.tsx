import { useEffect, useState, type FormEvent } from "react";
import { useHydrated } from "@tanstack/react-router";
import { Check, Cloud, KeyRound, Plus, Printer, Settings2, ShieldCheck, Store, Trash2, UserRound, Wifi } from "lucide-react";
import { toast } from "sonner";
import { hashPin, validatePin } from "@/lib/pos-auth";
import type { Cashier, Currency, PosDatabase } from "@/lib/pos-types";

interface SettingsScreenProps {
  database: PosDatabase;
  onUpdate: (updater: (current: PosDatabase) => PosDatabase) => void;
  onTestConnection: (syncUrl: string, tillKey: string) => Promise<void>;
  testingConnection: boolean;
}

export function SettingsScreen({ database, onUpdate, onTestConnection, testingConnection }: SettingsScreenProps) {
  const [shopName, setShopName] = useState(database.settings.shopName);
  const [currency, setCurrency] = useState<Currency>(database.settings.currency);
  const [syncUrl, setSyncUrl] = useState(database.settings.syncUrl);
  const [tillKey, setTillKey] = useState(database.settings.tillKey);
  const [printers, setPrinters] = useState<Array<{ name: string; isDefault: boolean }>>([]);
  const [newName, setNewName] = useState("");
  const [newPin, setNewPin] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "cashier">("cashier");
  const [resetPins, setResetPins] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (window.posDesktop) void window.posDesktop.listPrinters().then(setPrinters).catch(() => setPrinters([]));
  }, []);

  function saveGeneral(event: FormEvent) {
    event.preventDefault();
    onUpdate((current) => ({ ...current, settings: { ...current.settings, shopName: shopName.trim(), currency } }));
    toast.success("Receipt settings saved.");
  }

  function saveConnection(event: FormEvent) {
    event.preventDefault();
    onUpdate((current) => ({ ...current, settings: { ...current.settings, syncUrl: syncUrl.trim(), tillKey: tillKey.trim() } }));
    toast.success("Sync settings saved on this till.");
  }

  async function addCashier(event: FormEvent) {
    event.preventDefault();
    const pinError = validatePin(newPin);
    if (pinError) { toast.error(pinError); return; }
    if (!newName.trim()) return;
    setBusy(true);
    const { hash, salt } = await hashPin(newPin);
    const cashier: Cashier = { id: crypto.randomUUID(), name: newName.trim(), pinHash: hash, pinSalt: salt, role: newRole, active: true, createdAt: new Date().toISOString() };
    onUpdate((current) => ({ ...current, cashiers: [...current.cashiers, cashier] }));
    setNewName(""); setNewPin(""); setBusy(false);
    toast.success(`${cashier.name} can now sign in with their PIN.`);
  }

  async function resetPin(cashier: Cashier) {
    const pin = resetPins[cashier.id] ?? "";
    const pinError = validatePin(pin);
    if (pinError) { toast.error(pinError); return; }
    const { hash, salt } = await hashPin(pin);
    onUpdate((current) => ({ ...current, cashiers: current.cashiers.map((item) => item.id === cashier.id ? { ...item, pinHash: hash, pinSalt: salt } : item) }));
    setResetPins((current) => ({ ...current, [cashier.id]: "" }));
    toast.success(`PIN updated for ${cashier.name}.`);
  }

  const hydrated = useHydrated();
  const isDesktop = hydrated && Boolean(window.posDesktop);

  return (
    <div className="scrollbar-thin flex-1 overflow-y-auto p-4 sm:p-7">
      <div className="mx-auto max-w-5xl">
        <p className="text-[11px] font-bold tracking-[0.16em] text-primary uppercase">Administration</p><h1 className="mt-1 text-3xl font-extrabold tracking-[-0.04em]">Till settings</h1><p className="mt-2 text-sm text-muted-foreground">Manage this shop, its cashiers, and the connected hardware.</p>
        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          <form className="pos-card p-5 sm:p-6" onSubmit={saveGeneral}>
            <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-secondary-foreground"><Store className="size-5" /></span><div><h2 className="font-extrabold">Shop & receipts</h2><p className="text-xs text-muted-foreground">Used on every printed receipt</p></div></div>
            <div className="mt-6"><label className="pos-label" htmlFor="settings-shop">Shop name</label><input id="settings-shop" className="pos-input" value={shopName} onChange={(event) => setShopName(event.target.value)} maxLength={60} required /></div>
            <div className="mt-4"><label className="pos-label" htmlFor="settings-currency">Currency</label><select id="settings-currency" className="pos-input" value={currency} onChange={(event) => setCurrency(event.target.value as Currency)}><option value="USD">US dollar ($)</option><option value="GBP">British pound (£)</option><option value="EUR">Euro (€)</option><option value="CAD">Canadian dollar (CA$)</option></select></div>
            <button className="pos-button-primary mt-5" disabled={!shopName.trim()}><Check className="size-4" />Save receipt settings</button>
          </form>
          <form className="pos-card p-5 sm:p-6" onSubmit={saveConnection}>
            <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-secondary-foreground"><Cloud className="size-5" /></span><div><h2 className="font-extrabold">WooCommerce sync</h2><p className="text-xs text-muted-foreground">Products in, completed cash orders out</p></div></div>
            <div className="mt-6"><label className="pos-label" htmlFor="sync-url">Published app address</label><input id="sync-url" className="pos-input font-mono text-xs" type="url" value={syncUrl} onChange={(event) => setSyncUrl(event.target.value)} placeholder="https://your-app.lovable.app" /></div>
            <div className="mt-4"><label className="pos-label" htmlFor="till-key">Till sync key</label><input id="till-key" className="pos-input font-mono text-xs" type="password" value={tillKey} onChange={(event) => setTillKey(event.target.value)} placeholder="Enter the private sync key" autoComplete="off" /><p className="mt-2 text-[11px] leading-5 text-muted-foreground">This key protects store sync and is stored only on this till. Stock reduces when each order syncs.</p></div>
            <div className="mt-5 flex flex-wrap gap-2"><button className="pos-button-primary" type="submit"><KeyRound className="size-4" />Save sync settings</button><button className="pos-button-secondary" type="button" disabled={testingConnection} onClick={() => { onUpdate((current) => ({ ...current, settings: { ...current.settings, syncUrl: syncUrl.trim(), tillKey: tillKey.trim() } })); void onTestConnection(syncUrl, tillKey); }}><Wifi className="size-4" />{testingConnection ? "Testing…" : "Test connection"}</button></div>
          </form>
          <section className="pos-card p-5 sm:p-6">
            <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-secondary-foreground"><Printer className="size-5" /></span><div><h2 className="font-extrabold">Receipt & cash drawer</h2><p className="text-xs text-muted-foreground">Epson-compatible ESC/POS · 80mm</p></div></div>
            <div className="mt-6"><label className="pos-label" htmlFor="printer-name">Windows receipt printer</label>{isDesktop ? <select id="printer-name" className="pos-input" value={database.settings.printerName} onChange={(event) => onUpdate((current) => ({ ...current, settings: { ...current.settings, printerName: event.target.value } }))}><option value="">Choose a printer…</option>{printers.map((printer) => <option key={printer.name} value={printer.name}>{printer.name}{printer.isDefault ? " (Default)" : ""}</option>)}</select> : <input id="printer-name" className="pos-input" value={database.settings.printerName} onChange={(event) => onUpdate((current) => ({ ...current, settings: { ...current.settings, printerName: event.target.value } }))} placeholder="Available in the Windows app" />}<p className="mt-2 text-[11px] text-muted-foreground">Install the printer in Windows first, then select its exact printer name.</p></div>
            <label className="mt-5 flex cursor-pointer items-center justify-between rounded-xl bg-panel p-4"><span><span className="block text-sm font-bold">Open cash drawer after sale</span><span className="mt-1 block text-xs text-muted-foreground">Sends the standard ESC/POS drawer pulse</span></span><input type="checkbox" className="size-5 accent-[var(--color-primary)]" checked={database.settings.drawerEnabled} onChange={(event) => onUpdate((current) => ({ ...current, settings: { ...current.settings, drawerEnabled: event.target.checked } }))} /></label>
            <button className="pos-button-secondary mt-4" disabled={!isDesktop || !database.settings.printerName} onClick={() => { if (window.posDesktop) void window.posDesktop.openDrawer(database.settings.printerName).then(() => toast.success("Drawer open command sent.")).catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Could not open the drawer.")); }}><Settings2 className="size-4" />Test cash drawer</button>
          </section>
          <section className="pos-card p-5 sm:p-6 lg:col-span-2">
            <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-secondary-foreground"><ShieldCheck className="size-5" /></span><div><h2 className="font-extrabold">Cashiers & secure PINs</h2><p className="text-xs text-muted-foreground">PINs are salted and hashed locally for offline sign-in</p></div></div>
            <div className="mt-6 grid gap-3 lg:grid-cols-2">
              {database.cashiers.map((cashier) => <div key={cashier.id} className="rounded-2xl border bg-panel/50 p-4">
                <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-primary font-bold text-primary-foreground">{cashier.name.slice(0, 1).toUpperCase()}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{cashier.name}</p><p className="text-xs text-muted-foreground capitalize">{cashier.role} · {cashier.active ? "Active" : "Disabled"}</p></div><button className="pos-icon-button" aria-label={`${cashier.active ? "Disable" : "Enable"} ${cashier.name}`} disabled={cashier.role === "admin" && database.cashiers.filter((item) => item.role === "admin" && item.active).length === 1} onClick={() => onUpdate((current) => ({ ...current, cashiers: current.cashiers.map((item) => item.id === cashier.id ? { ...item, active: !item.active } : item) }))}>{cashier.active ? <Trash2 className="size-4" /> : <Plus className="size-4" />}</button></div>
                <div className="mt-4 flex gap-2"><input className="pos-input h-10 font-mono text-xs" type="password" inputMode="numeric" placeholder="New 6-digit PIN" aria-label={`New PIN for ${cashier.name}`} value={resetPins[cashier.id] ?? ""} onChange={(event) => setResetPins((current) => ({ ...current, [cashier.id]: event.target.value.replace(/\D/g, "").slice(0, 6) }))} /><button className="pos-button-secondary h-10 shrink-0 text-xs" onClick={() => void resetPin(cashier)}>Reset PIN</button></div>
              </div>)}
            </div>
            <form onSubmit={addCashier} className="mt-5 rounded-2xl bg-secondary/60 p-4"><p className="mb-4 flex items-center gap-2 text-sm font-bold"><UserRound className="size-4" />Add a cashier</p><div className="grid gap-3 md:grid-cols-[1fr_0.7fr_0.6fr_auto]"><input className="pos-input bg-card" placeholder="Cashier name" value={newName} onChange={(event) => setNewName(event.target.value)} maxLength={60} required /><input className="pos-input bg-card font-mono" type="password" inputMode="numeric" placeholder="6-digit PIN" value={newPin} onChange={(event) => setNewPin(event.target.value.replace(/\D/g, "").slice(0, 6))} required /><select className="pos-input bg-card" value={newRole} onChange={(event) => setNewRole(event.target.value as "admin" | "cashier")}><option value="cashier">Cashier</option><option value="admin">Admin</option></select><button className="pos-button-primary" disabled={busy || !newName.trim() || newPin.length !== 6}><Plus className="size-4" />Add</button></div></form>
          </section>
        </div>
      </div>
    </div>
  );
}
