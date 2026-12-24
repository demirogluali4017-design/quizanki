"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export interface YearSummaryData {
  year: number;
  totalWords: number;
  newWords: number;
  totalReviews: number;
  activeDays: number;
  successRate: number | null;
  longestStreak: number;
  busiestMonth: string | null;
  bestWord: { word: string; successRate: number } | null;
  struggledWord: { word: string; incorrectCount: number } | null;
}

const SLIDE_COUNT = 6;

export default function YearSummary({ data }: { data: YearSummaryData }) {
  const [slide, setSlide] = useState(0);
  const [sharing, setSharing] = useState(false);

  const next = () => setSlide((current) => Math.min(SLIDE_COUNT - 1, current + 1));
  const previous = () => setSlide((current) => Math.max(0, current - 1));

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") next();
      if (event.key === "ArrowLeft") previous();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function shareSummary() {
    setSharing(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1920;
      const context = canvas.getContext("2d");
      if (!context) return;

      context.fillStyle = "#203b30";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = "#d7ed99";
      context.beginPath();
      context.arc(1080, 420, 430, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#e58b74";
      context.beginPath();
      context.arc(-80, 1440, 340, 0, Math.PI * 2);
      context.fill();

      context.fillStyle = "#dceadb";
      context.font = "700 42px Trebuchet MS";
      context.fillText("QUIZANKI · " + data.year + " ÖZETİ", 90, 130);

      context.fillStyle = "#fffdf7";
      context.font = "700 120px Georgia";
      drawWrappedText(context, `${data.newWords} kelimeyle`, 90, 300, 900, 132);
      context.fillText("yılı tamamladın.", 90, 640);

      context.fillStyle = "#315b49";
      roundedRect(context, 90, 790, 900, 650, 48);
      context.fill();

      context.fillStyle = "#dceadb";
      context.font = "700 38px Trebuchet MS";
      context.fillText("TOPLAM TEKRAR", 150, 910);
      context.fillStyle = "#fffdf7";
      context.font = "700 100px Georgia";
      context.fillText(String(data.totalReviews), 150, 1030);

      context.fillStyle = "#dceadb";
      context.font = "700 38px Trebuchet MS";
      context.fillText("BAŞARI ORANI", 150, 1190);
      context.fillStyle = "#fffdf7";
      context.font = "700 100px Georgia";
      context.fillText(data.successRate === null ? "—" : `%${data.successRate}`, 150, 1310);

      if (data.struggledWord) {
        context.fillStyle = "#203b30";
        context.fillRect(0, 1580, 1080, 340);
        context.fillStyle = "#dceadb";
        context.font = "700 34px Trebuchet MS";
        context.fillText("AKLIN NEREDEYDİ?", 90, 1690);
        context.fillStyle = "#fffdf7";
        context.font = "700 82px Georgia";
        context.fillText(data.struggledWord.word, 90, 1795);
      }

      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((result) =>
          result ? resolve(result) : reject(new Error("Kart oluşturulamadı")),
        "image/png")
      );
      const file = new File([blob], `quizanki-${data.year}.png`, { type: "image/png" });
      const shareText = `${data.year} yılında ${data.newWords} kelime öğrendim.`;

      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share({ title: "Quizanki Yılın Özeti", text: shareText, files: [file] });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        link.click();
        URL.revokeObjectURL(url);
      }
    } finally {
      setSharing(false);
    }
  }

  return (
    <main
      className="year-summary relative mx-auto flex min-h-[100svh] max-w-lg flex-col overflow-hidden bg-[#203b30] px-6 pb-8 pt-6 text-[#fffdf7]"
      onTouchStart={(event) => {
        (event.currentTarget as HTMLElement).dataset.touchX = String(event.touches[0].clientX);
      }}
      onTouchEnd={(event) => {
        const start = Number((event.currentTarget as HTMLElement).dataset.touchX);
        const end = event.changedTouches[0].clientX;
        if (start - end > 45) next();
        if (end - start > 45) previous();
      }}
    >
      <div className="summary-orbit summary-orbit-top" />
      <div className="summary-orbit summary-orbit-bottom" />

      <header className="relative z-10 flex items-center justify-between">
        <p className="text-[11px] font-bold tracking-[0.18em] text-[#cbe1d1] uppercase">
          Quizanki · {data.year}
        </p>
        <Link
          href="/"
          aria-label="Özeti kapat"
          className="grid h-10 w-10 place-items-center rounded-full border border-white/20 text-xl"
        >
          ×
        </Link>
      </header>

      <section className="relative z-10 flex flex-1 items-center">
        {slide === 0 && (
          <div className="summary-enter">
            <span className="summary-pill">{data.year} Özeti</span>
            <h1 className="mt-5 max-w-sm font-display text-[58px] leading-[0.92] tracking-[-0.055em]">
              Senin yılın buydu.
            </h1>
            <p className="mt-5 max-w-[280px] text-base leading-relaxed text-[#cbe1d1]">
              Bir kelimeyle başlayan, {data.activeDays} gün boyunca çalışan bir öğrenme hikâyesi.
            </p>
          </div>
        )}

        {slide === 1 && (
          <div className="summary-enter w-full">
            <p className="summary-eyebrow">Yılın kelime hazinesi</p>
            <div className="font-display text-[104px] leading-[0.92] tracking-[-0.07em]">
              {data.newWords}
            </div>
            <h2 className="mt-3 max-w-xs font-display text-4xl leading-[1.02] tracking-tight">
              kelime artık seninle.
            </h2>
            <div className="mt-8 grid grid-cols-2 gap-3">
              <Metric value={String(data.totalReviews)} label="toplam tekrar" />
              <Metric
                value={data.successRate === null ? "—" : `%${data.successRate}`}
                label="genel başarı oranı"
              />
              <div className="col-span-2 rounded-2xl bg-[#d7ed99] px-5 py-5 text-[#203b30]">
                <strong className="block font-display text-[40px] leading-none">
                  {data.activeDays} gün
                </strong>
                <span className="mt-2 block text-sm">aktif çalıştın</span>
              </div>
            </div>
          </div>
        )}

        {slide === 2 && (
          <div className="summary-enter w-full">
            <p className="summary-eyebrow">En yoğun ayın</p>
            <h2 className="font-display text-[64px] leading-[0.95] tracking-[-0.06em]">
              {data.busiestMonth ?? "Henüz veri yok"}
            </h2>
            <p className="mt-5 max-w-[300px] text-lg leading-relaxed text-[#cbe1d1]">
              {data.busiestMonth
                ? "Bu ay ritmi yakaladın ve en çok tekrarı burada yaptın."
                : "Bu yıl için henüz tekrar kaydı oluşmamış."}
            </p>
            <div className="mt-8 rounded-3xl border border-white/10 bg-white/8 p-6">
              <p className="text-sm text-[#a9c9b5]">En uzun serin</p>
              <p className="mt-1 font-display text-6xl">{data.longestStreak} gün</p>
            </div>
          </div>
        )}

        {slide === 3 && (
          <div className="summary-enter w-full">
            <p className="summary-eyebrow">Genel en güçlü kelimen</p>
            <h2 className="mt-2 font-display text-[64px] leading-[0.95] tracking-[-0.06em]">
              {data.bestWord?.word ?? "Henüz seçemedik"}
            </h2>
            {data.bestWord ? (
              <p className="mt-5 max-w-[300px] text-lg leading-relaxed text-[#cbe1d1]">
                Genel başarı oranın <strong className="text-[#d7ed99]">%{data.bestWord.successRate}</strong>.
                Bu kelime seninle artık oldukça iyi anlaşmış.
              </p>
            ) : (
              <p className="mt-5 text-[#cbe1d1]">En az 3 cevap verilen kelimelerde belirlenecek.</p>
            )}
          </div>
        )}

        {slide === 4 && (
          <div className="summary-enter w-full">
            <p className="summary-eyebrow">Aklın nerede?</p>
            <h2 className="mt-2 font-display text-[64px] leading-[0.95] tracking-[-0.06em]">
              {data.struggledWord?.word ?? "Henüz kimse değil"}
            </h2>
            <p className="mt-5 max-w-[310px] text-lg leading-relaxed text-[#cbe1d1]">
              {data.struggledWord
                ? `${data.struggledWord.incorrectCount} kez seni zorladı. Biraz mesafe iyi geldi; sanırım tekrar geleceksin.`
                : "Bu yılı biraz fazla çok iyi geçirmişsin!"}
            </p>
          </div>
        )}

        {slide === 5 && (
          <div className="summary-enter w-full">
            <div className="rounded-[28px] border border-white/10 bg-[#315b49] p-6">
              <p className="text-[11px] font-bold tracking-[0.18em] text-[#cbe1d1] uppercase">
                Quizanki · {data.year}
              </p>
              <h2 className="mt-10 max-w-xs font-display text-[42px] leading-[1] tracking-[-0.05em]">
                {data.newWords} kelimeyi daha yakından tanıdım.
              </h2>
              {data.struggledWord && (
                <div className="mt-8 rounded-2xl bg-[#f1eddf] px-5 py-4 text-[#26342d]">
                  <small className="block text-[10px] font-bold tracking-[0.12em] text-[#8b917e] uppercase">
                    Aklın nerede?
                  </small>
                  <strong className="mt-1 block font-display text-[28px]">
                    {data.struggledWord.word}
                  </strong>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={shareSummary}
              disabled={sharing}
              className="mt-5 h-14 w-full rounded-full bg-[#d7ed99] text-base font-bold text-[#203b30]"
            >
              {sharing ? "Kart hazırlanıyor…" : "Kartı paylaş"}
            </button>
          </div>
        )}
      </section>

      <footer className="relative z-10 flex items-end gap-2">
        {Array.from({ length: SLIDE_COUNT }).map((_, index) => (
          <button
            type="button"
            key={index}
            aria-label={`${index + 1}. slayta git`}
            onClick={() => setSlide(index)}
            className={`h-1 flex-1 rounded-full transition ${
              index === slide ? "bg-[#fffdf7]" : "bg-white/25"
            }`}
          />
        ))}
      </footer>
    </main>
  );
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-[#f1eddf] px-4 py-5 text-[#203b30]">
      <strong className="block font-display text-[40px] leading-none">{value}</strong>
      <span className="mt-2 block text-xs text-[#747b70]">{label}</span>
    </div>
  );
}

function roundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
}

function drawWrappedText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  const words = text.split(" ");
  let line = "";
  let lineY = y;
  words.forEach((word) => {
    const testLine = line ? `${line} ${word}` : word;
    if (context.measureText(testLine).width > maxWidth && line) {
      context.fillText(line, x, lineY);
      line = word;
      lineY += lineHeight;
    } else {
      line = testLine;
    }
  });
  context.fillText(line, x, lineY);
}
