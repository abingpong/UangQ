import type { ScreenId } from '../../data/screens';

const W = 780;
const H = 1688;

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawStatusBar(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#18181b';
  ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('09:41', 64, 78);

  // Dynamic Island / camera pill
  roundRect(ctx, W / 2 - 96, 44, 192, 46, 23);
  ctx.fillStyle = '#18181b';
  ctx.fill();

  // Battery & signal bars
  ctx.fillStyle = '#18181b';
  roundRect(ctx, W - 122, 58, 56, 26, 7);
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 3;
  ctx.stroke();
  roundRect(ctx, W - 117, 63, 42, 16, 4);
  ctx.fill();
}

function drawHeader(ctx: CanvasRenderingContext2D, title: string, subtitle: string) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#71717a';
  ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, 52, 178);

  ctx.fillStyle = '#18181b';
  ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(title, 52, 236);
}

function drawBottomBar(ctx: CanvasRenderingContext2D, activeIdx: number) {
  const barY = H - 148;
  roundRect(ctx, 36, barY, W - 72, 108, 34);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e6e6f0';
  ctx.lineWidth = 2;
  ctx.stroke();

  const labels = ['Beranda', 'Dompet', 'Catat', 'Laporan'];
  const step = (W - 120) / labels.length;
  labels.forEach((label, i) => {
    const cx = 60 + step * i + step / 2;
    const isActive = i === activeIdx;
    roundRect(ctx, cx - 26, barY + 22, 52, 10, 5);
    ctx.fillStyle = isActive ? '#5b4df7' : '#d4d4d8';
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.font = `${isActive ? '700' : '500'} 22px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillStyle = isActive ? '#5b4df7' : '#71717a';
    ctx.fillText(label, cx, barY + 74);
  });
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill = '#ffffff',
  stroke = '#e6e6f0',
) {
  roundRect(ctx, x, y, w, h, 32);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawVoiceScreen(ctx: CanvasRenderingContext2D) {
  drawHeader(ctx, 'Catat Suara', 'Contoh input cepat');

  // Waveform box
  drawCard(ctx, 52, 286, W - 104, 296, '#f0effe', '#d8d4fe');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#5b4df7';
  ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Rekaman selesai · Contoh', W / 2, 356);

  const heights = [28, 52, 92, 64, 110, 76, 46, 98, 60, 40, 72, 36];
  const barW = 14;
  const gap = 16;
  const startX = W / 2 - (heights.length * (barW + gap) - gap) / 2;
  heights.forEach((bh, idx) => {
    roundRect(ctx, startX + idx * (barW + gap), 450 - bh / 2, barW, bh, 7);
    ctx.fillStyle = idx % 2 === 0 ? '#5b4df7' : '#8b7ff9';
    ctx.fill();
  });

  ctx.fillStyle = '#18181b';
  ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('"makan siang 25 ribu"', W / 2, 548);

  // Draft preview card
  drawCard(ctx, 52, 624, W - 104, 484);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#71717a';
  ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Pratinjau draf transaksi', 92, 686);

  // Category pill
  roundRect(ctx, 92, 718, 174, 54, 27);
  ctx.fillStyle = '#fff7ed';
  ctx.fill();
  ctx.fillStyle = '#f97316';
  ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Makan', 179, 754);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#dc2626';
  ctx.font = '800 54px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('-Rp 25.000', 92, 856);

  const rows = [
    ['Catatan', 'Makan siang'],
    ['Dompet', 'GoPay'],
    ['Tanggal', 'Hari ini, 12:30'],
  ];
  rows.forEach(([k, v], i) => {
    const ry = 924 + i * 56;
    ctx.fillStyle = '#71717a';
    ctx.font = '500 25px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(k, 92, ry);
    ctx.fillStyle = '#18181b';
    ctx.font = '600 25px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(v, W - 92, ry);
  });

  // Confirm button
  roundRect(ctx, 52, 1164, W - 104, 108, 28);
  ctx.fillStyle = '#5b4df7';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Simpan Transaksi', W / 2, 1230);

  drawBottomBar(ctx, 2);
}

function drawReceiptScreen(ctx: CanvasRenderingContext2D) {
  drawHeader(ctx, 'Pindai Struk', 'Contoh hasil pembacaan');

  // Receipt paper card
  drawCard(ctx, 52, 286, W - 104, 620, '#ffffff', '#d4d4e4');

  // Green badge "Terbaca"
  roundRect(ctx, 92, 330, 178, 52, 26);
  ctx.fillStyle = '#dcfce7';
  ctx.fill();
  ctx.fillStyle = '#16a34a';
  ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('● Terbaca', 181, 365);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#18181b';
  ctx.font = '800 36px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Minimarket Nusantara', 92, 444);

  ctx.fillStyle = '#71717a';
  ctx.font = '500 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('07 Des 2026 · 14:15 WIB', 92, 488);

  // Dashed divider
  ctx.strokeStyle = '#e4e4ec';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(92, 530);
  ctx.lineTo(W - 92, 530);
  ctx.stroke();
  ctx.setLineDash([]);

  const items = [
    ['Air Mineral 600ml', 'Rp 4.500'],
    ['Roti Tawar Gandum', 'Rp 18.000'],
    ['Kopi Susu Kaleng', 'Rp 9.500'],
  ];
  items.forEach(([name, price], i) => {
    const iy = 590 + i * 62;
    ctx.fillStyle = '#52525b';
    ctx.font = '500 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(name, 92, iy);
    ctx.fillStyle = '#18181b';
    ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(price, W - 92, iy);
  });

  ctx.strokeStyle = '#e4e4ec';
  ctx.beginPath();
  ctx.moveTo(92, 774);
  ctx.lineTo(W - 92, 774);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#18181b';
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Total Belanja', 92, 842);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#dc2626';
  ctx.font = '800 38px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Rp 32.000', W - 92, 844);

  // Wallet target card
  drawCard(ctx, 52, 944, W - 104, 152, '#f7f7fb', '#e6e6f0');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#71717a';
  ctx.font = '500 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Masuk ke kategori & dompet', 92, 1004);
  ctx.fillStyle = '#18181b';
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Belanja · Tunai', 92, 1054);

  roundRect(ctx, 52, 1144, W - 104, 108, 28);
  ctx.fillStyle = '#5b4df7';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Konfirmasi & Simpan', W / 2, 1210);

  drawBottomBar(ctx, 2);
}

function drawWalletsScreen(ctx: CanvasRenderingContext2D) {
  drawHeader(ctx, 'Semua Dompet', 'Contoh ringkasan saldo');

  // Total balance card
  drawCard(ctx, 52, 286, W - 104, 240, '#5b4df7', '#5b4df7');
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Total saldo gabungan', 94, 356);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 58px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Rp 4.850.000', 94, 438);

  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.font = '500 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('3 sumber dana aktif · Contoh tampilan', 94, 492);

  const wallets = [
    { name: 'Tunai', sub: 'Dompet harian', amount: 'Rp 450.000', badge: '#16a34a', bg: '#dcfce7' },
    { name: 'BCA', sub: 'Rekening bank utama', amount: 'Rp 3.200.000', badge: '#2563eb', bg: '#dbeafe' },
    { name: 'GoPay', sub: 'E-wallet', amount: 'Rp 1.200.000', badge: '#5b4df7', bg: '#f0effe' },
  ];

  wallets.forEach((w, i) => {
    const cy = 564 + i * 214;
    drawCard(ctx, 52, cy, W - 104, 184);

    roundRect(ctx, 90, cy + 44, 96, 96, 26);
    ctx.fillStyle = w.bg;
    ctx.fill();
    ctx.fillStyle = w.badge;
    ctx.textAlign = 'center';
    ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(w.name.slice(0, 2).toUpperCase(), 138, cy + 104);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#18181b';
    ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(w.name, 214, cy + 78);

    ctx.fillStyle = '#71717a';
    ctx.font = '500 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(w.sub, 214, cy + 122);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#18181b';
    ctx.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(w.amount, W - 90, cy + 102);
  });

  drawBottomBar(ctx, 1);
}

function drawReportScreen(ctx: CanvasRenderingContext2D) {
  drawHeader(ctx, 'Laporan Bulanan', 'Contoh ringkasan Desember');

  // Donut card
  drawCard(ctx, 52, 286, W - 104, 520);
  const cx = W / 2;
  const cy = 508;
  const radius = 148;

  const slices = [
    { frac: 0.48, color: '#f97316' },
    { frac: 0.30, color: '#2563eb' },
    { frac: 0.22, color: '#16a34a' },
  ];

  let startAngle = -Math.PI / 2;
  slices.forEach((s) => {
    const endAngle = startAngle + s.frac * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, endAngle);
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 46;
    ctx.lineCap = 'butt';
    ctx.stroke();
    startAngle = endAngle;
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#71717a';
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Total keluar', cx, cy - 12);
  ctx.fillStyle = '#18181b';
  ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Rp 2.450.000', cx, cy + 32);

  ctx.fillStyle = '#71717a';
  ctx.font = '500 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Porsi pengeluaran per kategori (contoh)', cx, 756);

  const cats = [
    { label: 'Makan', pct: '48%', amount: 'Rp 1.176.000', color: '#f97316' },
    { label: 'Transport', pct: '30%', amount: 'Rp 735.000', color: '#2563eb' },
    { label: 'Belanja', pct: '22%', amount: 'Rp 539.000', color: '#16a34a' },
  ];

  cats.forEach((c, i) => {
    const ry = 842 + i * 144;
    drawCard(ctx, 52, ry, W - 104, 120);

    roundRect(ctx, 88, ry + 42, 36, 36, 12);
    ctx.fillStyle = c.color;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#18181b';
    ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`${c.label} (${c.pct})`, 144, ry + 70);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#18181b';
    ctx.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(c.amount, W - 88, ry + 70);
  });

  drawBottomBar(ctx, 3);
}

export function createScreenCanvas(screen: ScreenId): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#f7f7fb';
  ctx.fillRect(0, 0, W, H);
  drawStatusBar(ctx);

  if (screen === 'voice') drawVoiceScreen(ctx);
  else if (screen === 'receipt') drawReceiptScreen(ctx);
  else if (screen === 'wallets') drawWalletsScreen(ctx);
  else drawReportScreen(ctx);

  return canvas;
}
