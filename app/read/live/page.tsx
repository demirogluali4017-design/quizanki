"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import ReadingView from "@/components/ReadingView";
import { ReadingPassage } from "@/lib/readings";

export default function LiveReadingPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center">
          <p className="text-sm text-slate-500">YDS parçası hazırlanıyor...</p>
        </main>
      }
    >
      <LiveReadingContent />
    </Suspense>
  );
}

function LiveReadingContent() {
  const searchParams = useSearchParams();
  const url = searchParams.get("url") ?? "";
  const [passage, setPassage] = useState<ReadingPassage | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!url) {
      setError("Makale adresi bulunamadı.");
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 55000);
    setPassage(null);
    setError("");

    async function generate() {
      try {
        const response = await fetch("/api/live-reading", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url }),
          signal: controller.signal,
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(body.error || "Gemini YDS parçası oluşturamadı.");
        }
        if (!body.passage) {
          throw new Error("Gemini geçerli bir okuma parçası döndürmedi.");
        }
        setPassage(body.passage as ReadingPassage);
      } catch (requestError) {
        if (requestError instanceof DOMException && requestError.name === "AbortError") {
          setError("Vercel isteği zaman aşımına uğradı. Tekrar dene.");
        } else {
          setError(requestError instanceof Error ? requestError.message : "YDS parçası oluşturulamadı.");
        }
      } finally {
        window.clearTimeout(timeout);
      }
    }

    void generate();
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [url, attempt]);

  if (passage) return <ReadingView passage={passage} />;

  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <div className="w-full max-w-lg rounded-[28px] border border-slate-200 bg-white px-6 py-10 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {!error ? (
          <>
            <div className="relative mx-auto h-28 w-28">
              <div className="reading-loader-ring absolute inset-0 rounded-full border-4 border-indigo-100 border-t-indigo-600 border-r-amber-400 dark:border-slate-700 dark:border-t-indigo-400" />
              <div className="absolute inset-8 grid place-items-center rounded-full bg-indigo-50 text-3xl dark:bg-indigo-950">
                📖
              </div>
            </div>
            <p className="mt-6 font-display text-2xl text-slate-900 dark:text-slate-50">
              YDS parçası hazırlanıyor
            </p>
            <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-slate-500 dark:text-slate-400">
              Seçilen makale Gemini ile okunuyor; özgün 180-280 kelimelik metin ve dört YDS sorusu oluşturuluyor.
            </p>
            <div className="mx-auto mt-6 flex max-w-xs gap-2" aria-label="Hazırlanıyor">
              {[0, 1, 2].map((step) => (
                <span
                  key={step}
                  className="reading-loading-dot h-1.5 flex-1 rounded-full bg-indigo-200 dark:bg-indigo-950"
                  style={{ animationDelay: `${step * 180}ms` }}
                />
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="text-lg font-semibold text-red-700 dark:text-red-300">YDS parçası oluşturulamadı</p>
            <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">{error}</p>
            <button
              type="button"
              onClick={() => setAttempt((value) => value + 1)}
              className="mt-5 h-11 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white"
            >
              Tekrar dene
            </button>
            <Link href="/read" className="mt-4 block text-sm font-medium text-indigo-600">
              Makale listesine dön
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
