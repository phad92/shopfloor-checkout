import { useState, type FormEvent } from "react";
import { ArrowRight, Delete, LockKeyhole, ShieldCheck, Store, WifiOff } from "lucide-react";
import type { Cashier } from "@/lib/pos-types";

interface PinScreenProps {
  cashiers: Cashier[];
  onSetup: (shopName: string, name: string, pin: string) => Promise<void>;
  onLogin: (cashier: Cashier, pin: string) => Promise<boolean>;
}

export function PinScreen({ cashiers, onSetup, onLogin }: PinScreenProps) {
  if (cashiers.length === 0) return <FirstRunSetup onSetup={onSetup} />;
  return <CashierLogin cashiers={cashiers} onLogin={onLogin} />;
}

function BrandMark() {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
        <Store className="size-5" strokeWidth={2.4} />
      </span>
      <div>
        <div className="text-xl font-extrabold tracking-[-0.04em]">FadronPOS</div>
        <div className="text-[10px] font-bold tracking-[0.2em] text-muted-foreground uppercase">One shop. One reliable till.</div>
      </div>
    </div>
  );
}

function FirstRunSetup({ onSetup }: { onSetup: PinScreenProps["onSetup"] }) {
  const [shopName, setShopName] = useState("FadronPOS");
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (pin !== confirmation) return setError("The PINs do not match.");
    setBusy(true);
    try {
      await onSetup(shopName, name, pin);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not set up this till.");
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[0.9fr_1.1fr]">
      <section className="relative hidden overflow-hidden bg-nav p-12 text-nav-foreground lg:flex lg:flex-col lg:justify-between">
        <BrandMark />
        <div className="max-w-lg">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-nav-foreground/15 px-3 py-1.5 text-xs font-semibold text-nav-muted">
            <ShieldCheck className="size-4 text-accent" /> Built for the counter, ready for the offline moments
          </div>
          <h1 className="text-5xl leading-[1.05] font-extrabold tracking-[-0.055em]">Your shop keeps moving, even when the internet doesn’t.</h1>
          <p className="mt-6 max-w-md text-base leading-7 text-nav-muted">Fast scanning, simple cash checkout, secure local PINs, and every sale safely queued for reconciliation.</p>
        </div>
        <div className="flex items-center gap-8 text-xs text-nav-muted">
          <span className="flex items-center gap-2"><WifiOff className="size-4 text-accent" /> Offline cash sales</span>
          <span className="flex items-center gap-2"><LockKeyhole className="size-4 text-accent" /> Encrypted PIN verification</span>
        </div>
      </section>
      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md animate-enter-up">
          <div className="mb-10 lg:hidden"><BrandMark /></div>
          <p className="mb-3 text-xs font-bold tracking-[0.16em] text-primary uppercase">First-run setup</p>
          <h2 className="text-3xl font-extrabold tracking-[-0.04em]">Set up your till</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Create the administrator account. You can add cashier PINs later in Settings.</p>
          <form className="mt-8 space-y-5" onSubmit={submit}>
            <div>
              <label className="pos-label" htmlFor="shop-name">Shop name on receipts</label>
              <input id="shop-name" className="pos-input" value={shopName} onChange={(event) => setShopName(event.target.value)} maxLength={60} required />
            </div>
            <div>
              <label className="pos-label" htmlFor="admin-name">Your name</label>
              <input id="admin-name" className="pos-input" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Alex Morgan" autoFocus maxLength={60} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="pos-label" htmlFor="admin-pin">6-digit PIN</label>
                <input id="admin-pin" className="pos-input font-mono tracking-[0.35em]" type="password" inputMode="numeric" value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))} required />
              </div>
              <div>
                <label className="pos-label" htmlFor="admin-confirm">Confirm PIN</label>
                <input id="admin-confirm" className="pos-input font-mono tracking-[0.35em]" type="password" inputMode="numeric" value={confirmation} onChange={(event) => setConfirmation(event.target.value.replace(/\D/g, "").slice(0, 6))} required />
              </div>
            </div>
            {error && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm font-semibold text-destructive">{error}</p>}
            <button className="pos-button-primary h-13 w-full" disabled={busy || !name.trim() || !shopName.trim() || pin.length !== 6 || confirmation.length !== 6}>
              {busy ? "Securing your till…" : "Create till & continue"}<ArrowRight className="size-4" />
            </button>
            <p className="text-center text-xs leading-5 text-muted-foreground">Your PIN is salted and hashed on this device. The plain PIN is never stored.</p>
          </form>
        </div>
      </section>
    </main>
  );
}

function CashierLogin({ cashiers, onLogin }: { cashiers: Cashier[]; onLogin: PinScreenProps["onLogin"] }) {
  const active = cashiers.filter((cashier) => cashier.active);
  const [selectedId, setSelectedId] = useState(active[0]?.id ?? "");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = active.find((cashier) => cashier.id === selectedId) ?? active[0];

  function press(key: string) {
    setError("");
    if (key === "backspace") setPin((value) => value.slice(0, -1));
    else if (pin.length < 6) setPin((value) => value + key);
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!selected || pin.length !== 6) return;
    setBusy(true);
    const valid = await onLogin(selected, pin);
    if (!valid) {
      setError("That PIN is incorrect. Try again.");
      setPin("");
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-nav p-5 text-nav-foreground">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl bg-card text-card-foreground shadow-lift md:grid-cols-[1fr_0.85fr]">
        <section className="p-7 sm:p-10">
          <BrandMark />
          <div className="mt-10">
            <p className="text-xs font-bold tracking-[0.16em] text-primary uppercase">Till sign in</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.04em]">Who’s at the counter?</h1>
            <p className="mt-2 text-sm text-muted-foreground">Select your name, then enter your private PIN.</p>
          </div>
          <div className="mt-7 space-y-2">
            {active.map((cashier) => (
              <button key={cashier.id} onClick={() => { setSelectedId(cashier.id); setPin(""); setError(""); }} className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${selected?.id === cashier.id ? "border-primary bg-secondary" : "border-border bg-card hover:bg-muted"}`}>
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary font-bold text-primary-foreground">{cashier.name.slice(0, 1).toUpperCase()}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{cashier.name}</span><span className="text-xs text-muted-foreground capitalize">{cashier.role}</span></span>
                {selected?.id === cashier.id && <span className="size-2.5 rounded-full bg-success" />}
              </button>
            ))}
          </div>
          <div className="mt-8 flex items-center gap-2 text-xs text-muted-foreground"><WifiOff className="size-4" /> PIN sign-in works without internet</div>
        </section>
        <form onSubmit={submit} className="bg-panel p-7 sm:p-10">
          <label htmlFor="cashier-pin" className="pos-label text-center">PIN for {selected?.name ?? "cashier"}</label>
          <input id="cashier-pin" type="password" inputMode="numeric" value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))} className="sr-only" autoFocus />
          <div className="my-5 flex justify-center gap-2.5" aria-label={`${pin.length} of 6 PIN digits entered`}>
            {Array.from({ length: 6 }, (_, index) => <span key={index} className={`size-3 rounded-full border transition ${index < pin.length ? "border-primary bg-primary" : "border-input bg-card"}`} />)}
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {["1","2","3","4","5","6","7","8","9"].map((key) => <button type="button" className="pos-key" key={key} onClick={() => press(key)}>{key}</button>)}
            <span />
            <button type="button" className="pos-key" onClick={() => press("0")}>0</button>
            <button type="button" className="pos-key text-muted-foreground" aria-label="Delete digit" onClick={() => press("backspace")}><Delete className="size-5" /></button>
          </div>
          {error && <p role="alert" className="mt-4 text-center text-xs font-semibold text-destructive">{error}</p>}
          <button className="pos-button-accent mt-5 h-13 w-full" disabled={busy || pin.length !== 6 || !selected}>{busy ? "Checking…" : "Open till"}<ArrowRight className="size-4" /></button>
        </form>
      </div>
    </main>
  );
}
