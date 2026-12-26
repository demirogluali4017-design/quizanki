"use client";

import { useEffect, useState } from "react";
import ReadingView from "@/components/ReadingView";
import { ReadingPassage } from "@/lib/readings";

export default function ReadingComposer() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passage, setPassage] = useState<ReadingPassage | null>(null);
  const [loadingStep, setLoadingStep] = useState(0);

  useEffect(() => {
    if (!busy) {
      setLoadingStep(0);
      return;
    }
    const timer = window.setInterval(() => {
      setLoadingStep((step) => (step + 1) % 4);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [busy]);

  async function formatText() {
    setBusy(true);
    setError(null);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch("/api/format-reading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error ?? "Düzenlenemedi.");
        return;
      }
      setPassage(body.passage);
    } catch (requestError) {
      if (requestError instanceof DOMException && requestError.name === "AbortError") {
        setError("Hazırlama süresi doldu. Metni kısaltıp yeniden deneyebilirsin.");
      } else {
        setError(requestError instanceof Error ? requestError.message : "Düzenlenemedi.");
      }
    } finally {
      window.clearTimeout(timeout);
      setBusy(false);
    }
  }

  if (passage) {
    return (
      <div>
        <button onClick={() => setPassage(null)} className="mb-3 text-sm font-medium text-indigo-600">
          Başka metin düzenle
        </button>
        <ReadingView passage={passage} />
      </div>
    );
  }

  return (
    <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      {busy && (
        <div className="absolute inset-0 z-20 flex min-h-full flex-col items-center justify-center bg-white/95 px-6 text-center backdrop-blur-sm dark:bg-slate-900/95">
          <div className="relative h-24 w-24">
            <div className="reading-loader-ring absolute inset-0 rounded-full border-4 border-indigo-100 border-t-indigo-600 border-r-amber-400 dark:border-slate-700 dark:border-t-indigo-400" />
            <div className="absolute inset-7 grid place-items-center rounded-full bg-indigo-50 text-2xl dark:bg-indigo-950">
              {["🧠", "📖", "✨", "✓"][loadingStep]}
            </div>
          </div>
          <p className="mt-5 font-display text-xl text-slate-900 dark:text-slate-50">
            {["Metni dikkatlice okuyorum", "YDS seviyesine getiriyorum", "Soru şıkları hazırlıyorum", "Son kontrolü yapıyorum"][loadingStep]}
          </p>
          <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500 dark:text-slate-400">
            Gemini yaklaşık 20-40 saniye çalışabilir. Bu sırada sayfayı kapatma.
          </p>
          <div className="mt-5 flex gap-2" aria-label="Hazırlık ilerleme noktaları">
            {[0, 1, 2, 3].map((step) => (
              <span
                key={step}
                className={`h-1.5 w-8 rounded-full transition-all ${
                  step <= loadingStep ? "bg-indigo-600" : "bg-slate-200 dark:bg-slate-700"
                }`}
              />
            ))}
          </div>
        </div>
      )}
      <h2 className="text-base font-semibold">Metni Gemini düzenlesin</h2>
      <p className="mt-1 text-sm text-slate-500">
        Fransızca parçayı yapıştır. Fiil, bağlaç, gönderim ve dört soru otomatik kurulur.
      </p>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={7}
        placeholder="Fransızca metin"
        className="mt-3 w-full rounded-xl border border-slate-200 bg-transparent px-3 py-2 text-sm dark:border-slate-700"
      />
      <button
        onClick={formatText}
        disabled={busy || text.trim().length < 80}
        className="mt-3 h-11 w-full rounded-xl bg-indigo-600 text-sm font-semibold text-white disabled:opacity-50"
      >
        {busy ? "Düzenleniyor..." : "Formata çevir"}
      </button>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </section>
  );
}
