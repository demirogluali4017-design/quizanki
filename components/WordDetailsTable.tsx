"use client";

import { useMemo, useState } from "react";
import { Flashcard } from "@/types";

type WordDetail = {
  card: Flashcard;
  correct: number;
  incorrect: number;
  total: number;
  rate: number | null;
};

export default function WordDetailsTable({ items }: { items: WordDetail[] }) {
  const [sortDirection, setSortDirection] = useState<"desc" | "asc">("desc");
  const sortedItems = useMemo(
    () =>
      [...items].sort((a, b) => {
        if (a.rate === null) return b.rate === null ? 0 : 1;
        if (b.rate === null) return -1;
        return sortDirection === "desc" ? b.rate - a.rate : a.rate - b.rate;
      }),
    [items, sortDirection]
  );

  const sortLabel =
    sortDirection === "desc" ? "Başarı: yüksekten düşüğe" : "Başarı: düşükten yükseğe";

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
      <table className="w-full text-sm">
        <thead className="bg-slate-100 text-left text-slate-500 dark:bg-slate-700 dark:text-slate-400">
          <tr>
            <th className="px-3 py-2 font-medium">Kelime</th>
            <th className="px-3 py-2 font-medium">Görülme</th>
            <th className="px-3 py-2 font-medium">Doğru</th>
            <th className="px-3 py-2 font-medium">Yanlış</th>
            <th className="px-3 py-2 font-medium">
              <button
                type="button"
                onClick={() => setSortDirection((direction) => (direction === "desc" ? "asc" : "desc"))}
                aria-label={`Sıralama yönü: ${sortLabel}. Değiştirmek için tıkla.`}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md text-left text-indigo-700 hover:text-indigo-900 focus-visible:outline-indigo-600 dark:text-indigo-300 dark:hover:text-indigo-100"
              >
                Başarı
                <span aria-hidden="true" className="text-xs">
                  {sortDirection === "desc" ? "↓" : "↑"}
                </span>
              </button>
            </th>
            <th className="px-3 py-2 font-medium">Interval</th>
            <th className="px-3 py-2 font-medium">Ease</th>
            <th className="px-3 py-2 font-medium">Son Tekrar</th>
            <th className="px-3 py-2 font-medium">Sonraki Tekrar</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
          {sortedItems.map(({ card, correct, incorrect, total, rate }) => (
            <tr key={card.id}>
              <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-100">{card.word}</td>
              <td className="px-3 py-2 text-slate-500 dark:text-slate-400">{total}</td>
              <td className="px-3 py-2 text-emerald-600">{correct}</td>
              <td className="px-3 py-2 text-red-500">{incorrect}</td>
              <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                {rate !== null ? `%${rate}` : "—"}
              </td>
              <td className="px-3 py-2 text-slate-500 dark:text-slate-400">{card.interval}g</td>
              <td className="px-3 py-2 text-slate-500 dark:text-slate-400">{card.ease_factor.toFixed(2)}</td>
              <td className="px-3 py-2 text-xs text-slate-400 dark:text-slate-500">
                {card.last_reviewed_at
                  ? new Date(card.last_reviewed_at).toLocaleDateString("tr-TR")
                  : "—"}
              </td>
              <td className="px-3 py-2 text-xs text-slate-400 dark:text-slate-500">
                {new Date(card.next_review_date).toLocaleDateString("tr-TR")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
