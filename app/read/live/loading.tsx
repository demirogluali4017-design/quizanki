export default function LiveReadingLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <div className="w-full max-w-lg rounded-[28px] border border-slate-200 bg-white px-6 py-10 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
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
          Kaynak özetinden özgün metin, anlamlı fiiller, bağlaçlar ve dört kaliteli soru oluşturuluyor.
          Bu işlem yaklaşık 20-40 saniye sürebilir.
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
      </div>
    </main>
  );
}
