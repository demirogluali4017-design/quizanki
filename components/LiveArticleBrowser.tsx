"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { LiveArticle } from "@/lib/liveArticles";

export default function LiveArticleBrowser({
  articles,
  sources,
}: {
  articles: LiveArticle[];
  sources: string[];
}) {
  const [selectedSource, setSelectedSource] = useState("all");
  const visibleArticles = useMemo(
    () => selectedSource === "all"
      ? articles
      : articles.filter((article) => article.source === selectedSource),
    [articles, selectedSource]
  );

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Makaleden YDS çalış</h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">
          Önce kaynağı seç, makale önizlemelerine göz at; istediğin makaleden özgün YDS metni ve soruları hazırla.
        </p>
      </div>

      <label className="block">
        <span className="mb-2 block text-sm font-medium text-slate-600 dark:text-slate-300">
          Haber / yayın kaynağı
        </span>
        <select
          value={selectedSource}
          onChange={(event) => setSelectedSource(event.target.value)}
          className="h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="all">Tüm kaynaklar ({articles.length})</option>
          {sources.map((source) => {
            const count = articles.filter((article) => article.source === source).length;
            return (
              <option key={source} value={source}>
                {source}{count === 0 ? " — şu an makale yok" : ` (${count})`}
              </option>
            );
          })}
        </select>
      </label>

      {visibleArticles.length > 0 ? (
        <div className="space-y-3">
          {visibleArticles.map((article) => (
            <article
              key={article.url}
              className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-500">
                {article.source} · {article.topic}
              </p>
              <h3 className="mt-2 text-lg font-semibold leading-snug">{article.title}</h3>
              {article.excerpt ? (
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  {article.excerpt.slice(0, 360)}{article.excerpt.length > 360 ? "…" : ""}
                </p>
              ) : (
                <p className="mt-2 text-sm text-slate-400">Kısa önizleme bu kaynak tarafından sunulmuyor.</p>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                <Link
                  href={`/read/live?url=${encodeURIComponent(article.url)}`}
                  className="inline-flex min-h-11 items-center rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white"
                >
                  Bu makaleden YDS hazırla
                </Link>
                <a
                  href={article.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-medium text-indigo-600 underline"
                >
                  Orijinal makaleyi aç
                </a>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-slate-300 p-5 text-sm leading-6 text-slate-500 dark:border-slate-700">
          {selectedSource === "all"
            ? "Akış şu an makale döndürmedi. Biraz sonra yeniden kontrol et."
            : `${selectedSource} şu anda makale yayınlamıyor veya akışına erişilemiyor. Başka bir kaynak seçebilirsin.`}
        </p>
      )}
    </section>
  );
}
