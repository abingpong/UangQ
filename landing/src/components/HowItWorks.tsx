const STEPS = [
  {
    number: '01',
    title: 'Unduh APK atau Buka di Browser',
    desc: 'Pasang langsung file APK Android di ponsel Anda, atau buka UangQ lewat browser tanpa instalasi.',
  },
  {
    number: '02',
    title: 'Masuk dengan Google atau Email',
    desc: 'Buat akun baru atau klik Lanjutkan dengan Google dalam hitungan detik untuk menyinkronkan catatan.',
  },
  {
    number: '03',
    title: 'Mulai Catat Harian',
    desc: 'Rekam suara, foto struk belanja, dan pantau saldo tunai, rekening bank, serta e-wallet dari satu tempat.',
  },
];

export function HowItWorks() {
  return (
    <section id="cara-kerja" className="border-t border-[var(--border-subtle)] bg-[var(--bg-page)] py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-bold tracking-wide text-[var(--brand-primary)] uppercase">
            Cara mulai
          </p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl">
            Langsung siap dipakai dalam tiga langkah.
          </h2>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {STEPS.map((step) => (
            <div
              key={step.number}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
            >
              <span className="inline-flex rounded-lg bg-[var(--brand-soft)] px-2.5 py-1 text-xs font-extrabold text-[var(--brand-primary)] tabular-nums">
                {step.number}
              </span>
              <h3 className="mt-4 text-lg font-bold text-[var(--text-primary)]">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
