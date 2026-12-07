import { useEffect, useState } from 'react';
import { Mic, Camera, PieChart, Wallet } from 'lucide-react';
import { SCREENS, type ScreenId } from '../../data/screens';

interface PhoneFallback2DProps {
  activeScreen: ScreenId;
  subtleTilt?: boolean;
}

function CodedScreenFallback({ activeScreen }: { activeScreen: ScreenId }) {
  if (activeScreen === 'voice') {
    return (
      <div className="flex h-full flex-col justify-between bg-[#f7f7fb] px-4 pt-4 pb-3 text-left">
        <div>
          <p className="text-[11px] font-semibold text-[#71717a]">Contoh input cepat</p>
          <h4 className="text-lg font-extrabold tracking-tight text-[#18181b]">Catat Suara</h4>

          <div className="mt-3 rounded-2xl border border-[#d8d4fe] bg-[#f0effe] p-3.5 text-center">
            <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-[#5b4df7] text-white">
              <Mic className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <p className="text-[11px] font-semibold text-[#5b4df7]">Rekaman selesai · Contoh</p>
            <p className="mt-1 text-sm font-bold text-[#18181b]">"makan siang 25 ribu"</p>
          </div>

          <div className="mt-3 rounded-2xl border border-[#e6e6f0] bg-white p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#71717a]">Pratinjau draf</span>
              <span className="rounded-full bg-[#fff7ed] px-2.5 py-0.5 text-[11px] font-bold text-[#f97316]">
                Makan
              </span>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#dc2626] tabular-nums">-Rp 25.000</p>
            <div className="mt-3 space-y-1.5 border-t border-[#f0f0f5] pt-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#71717a]">Catatan</span>
                <span className="font-semibold text-[#18181b]">Makan siang</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717a]">Dompet</span>
                <span className="font-semibold text-[#18181b]">GoPay</span>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-[#5b4df7] py-2.5 text-center text-xs font-bold text-white">
          Simpan Transaksi
        </div>
      </div>
    );
  }

  if (activeScreen === 'receipt') {
    return (
      <div className="flex h-full flex-col justify-between bg-[#f7f7fb] px-4 pt-4 pb-3 text-left">
        <div>
          <p className="text-[11px] font-semibold text-[#71717a]">Contoh hasil pembacaan</p>
          <h4 className="text-lg font-extrabold tracking-tight text-[#18181b]">Pindai Struk</h4>

          <div className="mt-3 rounded-2xl border border-[#e6e6f0] bg-white p-3.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#dcfce7] px-2.5 py-0.5 text-[11px] font-bold text-[#16a34a]">
              <Camera className="h-3 w-3" strokeWidth={1.75} />
              Terbaca
            </div>
            <p className="mt-2.5 text-sm font-extrabold text-[#18181b]">Minimarket Nusantara</p>
            <p className="text-[11px] text-[#71717a]">07 Des 2026 · 14:15 WIB</p>

            <div className="my-2.5 border-t border-dashed border-[#e4e4ec]" />

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-[#52525b]">
                <span>Air Mineral 600ml</span>
                <span className="font-semibold text-[#18181b] tabular-nums">Rp 4.500</span>
              </div>
              <div className="flex justify-between text-[#52525b]">
                <span>Roti Tawar Gandum</span>
                <span className="font-semibold text-[#18181b] tabular-nums">Rp 18.000</span>
              </div>
              <div className="flex justify-between text-[#52525b]">
                <span>Kopi Susu Kaleng</span>
                <span className="font-semibold text-[#18181b] tabular-nums">Rp 9.500</span>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-[#e6e6f0] pt-2.5">
              <span className="text-xs font-bold text-[#18181b]">Total Belanja</span>
              <span className="text-base font-extrabold text-[#dc2626] tabular-nums">Rp 32.000</span>
            </div>
          </div>

          <div className="mt-2.5 rounded-xl border border-[#e6e6f0] bg-white px-3.5 py-2.5 text-xs">
            <span className="text-[#71717a]">Kategori & dompet: </span>
            <span className="font-bold text-[#18181b]">Belanja · Tunai</span>
          </div>
        </div>

        <div className="rounded-xl bg-[#5b4df7] py-2.5 text-center text-xs font-bold text-white">
          Konfirmasi & Simpan
        </div>
      </div>
    );
  }

  if (activeScreen === 'wallets') {
    return (
      <div className="flex h-full flex-col justify-between bg-[#f7f7fb] px-4 pt-4 pb-3 text-left">
        <div>
          <p className="text-[11px] font-semibold text-[#71717a]">Contoh ringkasan saldo</p>
          <h4 className="text-lg font-extrabold tracking-tight text-[#18181b]">Semua Dompet</h4>

          <div className="mt-3 rounded-2xl bg-[#5b4df7] p-4 text-white">
            <p className="text-[11px] font-medium text-white/80">Total saldo gabungan</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">Rp 4.850.000</p>
            <p className="mt-1 text-[11px] text-white/80">3 sumber dana aktif</p>
          </div>

          <div className="mt-3 space-y-2">
            {[
              { name: 'Tunai', desc: 'Dompet harian', amount: 'Rp 450.000', tagBg: '#dcfce7', tagText: '#16a34a' },
              { name: 'BCA', desc: 'Rekening bank', amount: 'Rp 3.200.000', tagBg: '#dbeafe', tagText: '#2563eb' },
              { name: 'GoPay', desc: 'E-wallet', amount: 'Rp 1.200.000', tagBg: '#f0effe', tagText: '#5b4df7' },
            ].map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between rounded-2xl border border-[#e6e6f0] bg-white px-3 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-[11px] font-extrabold"
                    style={{ backgroundColor: item.tagBg, color: item.tagText }}
                  >
                    <Wallet className="h-4 w-4" strokeWidth={1.75} />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#18181b]">{item.name}</p>
                    <p className="text-[10px] text-[#71717a]">{item.desc}</p>
                  </div>
                </div>
                <span className="text-xs font-extrabold text-[#18181b] tabular-nums">{item.amount}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#e6e6f0] bg-white py-2 text-center text-[11px] font-semibold text-[#52525b]">
          Pemisahan otomatis per dompet
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col justify-between bg-[#f7f7fb] px-4 pt-4 pb-3 text-left">
      <div>
        <p className="text-[11px] font-semibold text-[#71717a]">Contoh ringkasan Desember</p>
        <h4 className="text-lg font-extrabold tracking-tight text-[#18181b]">Laporan Bulanan</h4>

        <div className="mt-3 rounded-2xl border border-[#e6e6f0] bg-white p-3.5 text-center">
          <div className="relative mx-auto flex h-28 w-28 items-center justify-center rounded-full"
            style={{
              background: 'conic-gradient(#f97316 0% 48%, #2563eb 48% 78%, #16a34a 78% 100%)',
            }}
          >
            <div className="flex h-[76px] w-[76px] flex-col items-center justify-center rounded-full bg-white">
              <PieChart className="h-3.5 w-3.5 text-[#71717a]" strokeWidth={1.75} />
              <span className="mt-0.5 text-[10px] font-bold text-[#18181b] tabular-nums">Rp 2,45 jt</span>
            </div>
          </div>
          <p className="mt-2.5 text-[11px] font-medium text-[#71717a]">Porsi pengeluaran kategori</p>
        </div>

        <div className="mt-2.5 space-y-1.5">
          {[
            { name: 'Makan (48%)', amount: 'Rp 1.176.000', color: '#f97316' },
            { name: 'Transport (30%)', amount: 'Rp 735.000', color: '#2563eb' },
            { name: 'Belanja (22%)', amount: 'Rp 539.000', color: '#16a34a' },
          ].map((cat) => (
            <div
              key={cat.name}
              className="flex items-center justify-between rounded-xl border border-[#e6e6f0] bg-white px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: cat.color }} />
                <span className="font-semibold text-[#18181b]">{cat.name}</span>
              </div>
              <span className="font-bold text-[#18181b] tabular-nums">{cat.amount}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-[#e6e6f0] bg-white py-2 text-center text-[11px] font-semibold text-[#5b4df7]">
        Ekspor & Bagikan Laporan
      </div>
    </div>
  );
}

export function ScreenContent({ activeScreen }: { activeScreen: ScreenId }) {
  const [imgFailed, setImgFailed] = useState(false);
  const screenMeta = SCREENS.find((s) => s.id === activeScreen);

  useEffect(() => {
    setImgFailed(false);
  }, [activeScreen]);

  if (screenMeta && !imgFailed) {
    return (
      <img
        src={screenMeta.screenshotPath}
        alt={`Tangkapan layar asli fitur ${screenMeta.featureTitle} di aplikasi UangQ`}
        loading="lazy"
        decoding="async"
        onError={() => setImgFailed(true)}
        className="h-full w-full object-cover object-top select-none"
      />
    );
  }

  return <CodedScreenFallback activeScreen={activeScreen} />;
}

export function PhoneFallback2D({ activeScreen, subtleTilt = false }: PhoneFallback2DProps) {
  return (
    <div className="flex h-[500px] w-full items-center justify-center sm:h-[540px]">
      <div
        className="relative h-[476px] w-[240px] rounded-[38px] border-[7px] border-[#1f2026] bg-[#1f2026] shadow-[0_24px_60px_-20px_rgba(24,24,27,0.28)] transition-transform duration-300 sm:h-[510px] sm:w-[258px]"
        style={
          subtleTilt
            ? { transform: 'perspective(1100px) rotateY(-8deg) rotateX(3deg)' }
            : undefined
        }
      >
        {/* Dynamic island pill */}
        <div className="pointer-events-none absolute top-2.5 left-1/2 z-20 h-4 w-16 -translate-x-1/2 rounded-full bg-[#18181b]" />

        {/* Inner screen */}
        <div className="h-full w-full overflow-hidden rounded-[30px] bg-[#f7f7fb] pt-5">
          <ScreenContent activeScreen={activeScreen} />
        </div>
      </div>
    </div>
  );
}
