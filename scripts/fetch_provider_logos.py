"""
Fetch official bank and e-wallet logos into assets/providers/<code>.png and generate
lib/providerLogoAssets.ts plus contact sheets for visual inspection.

Usage:
  python scripts/fetch_provider_logos.py
"""
from __future__ import annotations

import concurrent.futures
import io
import json
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "assets" / "providers"
ASSETS_TS = ROOT / "lib" / "providerLogoAssets.ts"
SCRATCH_DIR = Path(tempfile.gettempdir()) / "uangq-provider-logos"
USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

# Each entry: code -> (itunes_specs, domain_fallbacks)
# itunes_specs: list of (term, country, allow_regex_on_track_or_seller)
# domain_fallbacks: list of official domain names for Google S2 favicon (sz=128)
SPECS: dict[str, tuple[list[tuple[str, str, str]], list[str]]] = {
    # Indonesian Banks
    "bca": ([("myBCA", "id", r"central asia|bca"), ("BCA mobile", "id", r"central asia|bca")], ["bca.co.id"]),
    "mandiri": ([("Livin' by Mandiri", "id", r"bank mandiri")], ["bankmandiri.co.id"]),
    "bri": ([("BRImo BRI", "id", r"rakyat indonesia|bri")], ["bri.co.id"]),
    "bni": ([("wondr by BNI", "id", r"negara indonesia|bni"), ("BNI Mobile Banking", "id", r"negara indonesia|bni")], ["bni.co.id"]),
    "bsi": ([("BYOND by BSI", "id", r"syariah indonesia|bsi"), ("BSI Mobile", "id", r"syariah indonesia|bsi")], ["bankbsi.co.id"]),
    "jago": ([("Bank Jago", "id", r"jago|artos")], ["jago.com"]),
    "seabank": ([("SeaBank Indonesia", "id", r"seabank")], ["seabank.co.id"]),
    "blu": ([("blu by BCA Digital", "id", r"bca digital|blu")], ["blubybcadigital.id"]),
    "jenius": ([("Jenius", "id", r"jenius|btpn|smbc")], ["jenius.com"]),
    "cimb": ([("OCTO Mobile by CIMB Niaga", "id", r"cimb niaga")], ["cimbniaga.co.id"]),
    "permata": ([("PermataME", "id", r"permata"), ("PermataMobile X", "id", r"permata")], ["permatabank.com"]),
    "danamon": ([("D-Bank PRO", "id", r"danamon")], ["danamon.co.id"]),
    "btn": ([("bale by BTN", "id", r"tabungan negara|btn"), ("BTN Mobile", "id", r"tabungan negara|btn")], ["btn.co.id"]),
    "ocbc-id": ([("OCBC mobile Indonesia", "id", r"ocbc")], ["ocbc.id"]),
    "mega": ([("M-Smile", "id", r"bank mega")], ["bankmega.com"]),
    "maybank-id": ([("M2U ID App", "id", r"maybank")], ["maybank.co.id"]),
    "panin": ([("Mobile Panin", "id", r"panin")], ["panin.co.id"]),
    "sinarmas": ([("SimobiPlus", "id", r"sinarmas")], ["banksinarmas.com"]),
    "muamalat": ([("Muamalat DIN", "id", r"muamalat")], ["bankmuamalat.co.id"]),
    "uob-id": ([("UOB TMRW Indonesia", "id", r"uob")], ["uob.co.id"]),
    "dbs-id": ([("digibank by DBS Indonesia", "id", r"dbs")], ["dbs.id", "dbs.com"]),
    "hsbc-id": ([("HSBC Indonesia", "id", r"hsbc")], ["hsbc.co.id", "hsbc.com"]),
    "allo": ([("Allo Bank", "id", r"allo bank|mega corpora")], ["allobank.com"]),
    "bnc": ([("neobank: BNC digital bank", "id", r"neo commerce|bnc|neobank")], ["bankneocommerce.co.id"]),
    "linebank": ([("LINE Bank by Hana Bank", "id", r"hana|line bank")], ["linebank.co.id"]),
    "krom": ([("Krom: Bank Digital", "id", r"krom")], ["krom.id"]),
    "superbank": ([("Superbank", "id", r"super bank indonesia|superbank")], ["superbank.id"]),
    "saqu": ([("Bank Saqu", "id", r"jasa jakarta|saqu")], ["banksaqu.co.id"]),
    "hibank": ([("hi by hibank", "id", r"hibank|bank hibank")], ["hibank.co.id"]),
    "bjb": ([("DIGI bank bjb", "id", r"jawa barat|bjb")], ["bankbjb.co.id"]),
    "dki": ([("JakOne Mobile", "id", r"bank dki")], ["bankdki.co.id"]),
    "jateng": ([("Bima Mobile", "id", r"jateng|jawa tengah")], ["bankjateng.co.id"]),
    "jatim": ([("JConnect Mobile", "id", r"bank jatim|jawa timur")], ["bankjatim.co.id"]),

    # International Banks
    "wise": ([("Wise", "us", r"wise payments|wise:")], ["wise.com"]),
    "revolut": ([("Revolut", "gb", r"revolut")], ["revolut.com"]),
    "payoneer": ([("Payoneer", "us", r"payoneer")], ["payoneer.com"]),
    "hsbc": ([("HSBC UK", "gb", r"hsbc"), ("HSBC Mobile Banking", "us", r"hsbc")], ["hsbc.com"]),
    "scb": ([("SC Mobile Singapore", "sg", r"standard chartered"), ("SC Mobile Malaysia", "my", r"standard chartered")], ["sc.com"]),
    "citi": ([("Citi Mobile", "us", r"citibank|citigroup")], ["citi.com"]),
    "dbs-sg": ([("DBS digibank", "sg", r"dbs bank")], ["dbs.com.sg", "dbs.com"]),
    "ocbc-sg": ([("OCBC Digital", "sg", r"oversea-chinese|ocbc")], ["ocbc.com"]),
    "uob-sg": ([("UOB TMRW", "sg", r"united overseas bank|uob")], ["uob.com.sg"]),
    "maybank-my": ([("MAE by Maybank2u", "my", r"maybank|malayan banking")], ["maybank2u.com.my"]),
    "cimb-my": ([("CIMB OCTO MY", "my", r"cimb")], ["cimb.com.my"]),
    "publicbank-my": ([("Public Bank", "my", r"public bank")], ["pbebank.com"]),
    "rhb-my": ([("RHB Mobile Banking", "my", r"rhb")], ["rhbgroup.com"]),
    "mufg": ([("三菱UFJ銀行", "jp", r"mufg|三菱ufj")], ["bk.mufg.jp", "mufg.jp"]),
    "smbc": ([("三井住友銀行", "jp", r"sumitomo mitsui|三井住友")], ["smbc.co.jp"]),
    "mizuho": ([("みずほダイレクトアプリ", "jp", r"mizuho|みずほ")], ["mizuhobank.co.jp"]),
    "rakuten-bank": ([("楽天銀行", "jp", r"rakuten bank|楽天銀行")], ["rakuten-bank.co.jp"]),
    "commbank": ([("CommBank", "au", r"commonwealth bank")], ["commbank.com.au"]),
    "anz": ([("ANZ Australia", "au", r"anz|australia and new zealand")], ["anz.com.au"]),
    "nab": ([("NAB", "au", r"national australia bank|nab")], ["nab.com.au"]),
    "westpac": ([("Westpac", "au", r"westpac")], ["westpac.com.au"]),
    "chase": ([("Chase Mobile", "us", r"jpmorgan chase")], ["chase.com"]),
    "bofa": ([("Bank of America", "us", r"bank of america")], ["bankofamerica.com"]),
    "wellsfargo": ([("Wells Fargo Mobile", "us", r"wells fargo")], ["wellsfargo.com"]),
    "capitalone": ([("Capital One Mobile", "us", r"capital one")], ["capitalone.com"]),
    "mercury": ([("Mercury: Business Banking", "us", r"mercury technologies")], ["mercury.com"]),
    "barclays": ([("Barclays", "gb", r"barclays")], ["barclays.co.uk"]),
    "monzo": ([("Monzo", "gb", r"monzo")], ["monzo.com"]),
    "starling": ([("Starling Bank", "gb", r"starling")], ["starlingbank.com"]),
    "lloyds": ([("Lloyds Bank Mobile Banking", "gb", r"lloyds")], ["lloydsbank.com"]),
    "n26": ([("N26 — Love your bank", "de", r"n26")], ["n26.com"]),
    "bunq": ([("bunq", "nl", r"bunq")], ["bunq.com"]),
    "ing": ([("ING Banking", "nl", r"\bing\b")], ["ing.nl", "ing.com"]),
    "santander": ([("Banco Santander", "es", r"santander"), ("Santander UK", "gb", r"santander")], ["bancosantander.es", "santander.co.uk"]),
    "deutsche": ([("Deutsche Bank Mobile", "de", r"deutsche bank")], ["db.com"]),
    "bnp": ([("Mes Comptes BNP Paribas", "fr", r"bnp paribas")], ["mabanque.bnpparibas", "bnpparibas.com"]),
    "ubs": ([("UBS Mobile Banking", "ch", r"\bubs\b")], ["ubs.com"]),

    # Indonesian E-Wallets
    "gopay": ([("GoPay: Transfer, Payment, QRIS", "id", r"gopay|goto")], ["gopay.co.id"]),
    "ovo": ([("OVO", "id", r"visionet|ovo")], ["ovo.id"]),
    "dana": ([("DANA", "id", r"espay|dana dompet")], ["dana.id"]),
    "shopeepay": ([("ShopeePay", "id", r"airpay|shopeepay")], ["shopeepay.co.id"]),
    "linkaja": ([("LinkAja", "id", r"fintek karya nusantara|linkaja")], ["linkaja.id"]),
    "astrapay": ([("AstraPay", "id", r"astra digital|astrapay")], ["astrapay.com"]),
    "isaku": ([("i.saku", "id", r"inti dunia sukses|i\.saku")], ["i-saku.com"]),
    "doku": ([("DOKU e-Wallet", "id", r"nusa satu inti|doku")], ["doku.com"]),
    "sakuku": ([("Sakuku", "id", r"central asia|sakuku")], ["bca.co.id"]),
    "motionpay": ([("MotionPay", "id", r"mnc teknologi|motionpay")], ["motionpay.id"]),
    "emoney": ([("Livin' by Mandiri", "id", r"bank mandiri")], ["bankmandiri.co.id"]),
    "flazz": ([("myBCA", "id", r"central asia|bca")], ["bca.co.id"]),
    "brizzi": ([("BRImo BRI", "id", r"rakyat indonesia|bri")], ["bri.co.id"]),
    "tapcash": ([("TapCash", "id", r"negara indonesia|bni|tapcash")], ["bni.co.id"]),

    # International E-Wallets
    "paypal": ([("PayPal", "us", r"paypal")], ["paypal.com"]),
    "applepay": ([("Apple Wallet", "us", r"apple")], ["apple.com"]),
    "googlepay": ([("Google Wallet", "us", r"google")], ["pay.google.com", "wallet.google"]),
    "skrill": ([("Skrill", "gb", r"skrill|paysafe")], ["skrill.com"]),
    "neteller": ([("NETELLER", "gb", r"neteller|skrill|paysafe")], ["neteller.com"]),
    "airtm": ([("Airtm", "us", r"airtm")], ["airtm.com"]),
    "klarna": ([("Klarna", "us", r"klarna")], ["klarna.com"]),
    "venmo": ([("Venmo", "us", r"venmo|paypal")], ["venmo.com"]),
    "cashapp": ([("Cash App", "us", r"block, inc|cash app")], ["cash.app"]),
    "zelle": ([("Zelle", "us", r"early warning|zelle")], ["zellepay.com"]),
    "alipay": ([("Alipay", "cn", r"alipay|ant|支付宝")], ["alipay.com"]),
    "wechatpay": ([("WeChat", "us", r"wechat|tencent")], ["pay.weixin.qq.com", "wechat.com"]),
    "grabpay": ([("Grab", "sg", r"grabtaxi|grab")], ["grab.com"]),
    "tng": ([("Touch n Go eWallet", "my", r"tng digital|touch.*go")], ["tngdigital.com.my"]),
    "boost": ([("Boost eWallet", "my", r"boost|axiata")], ["myboost.co"]),
    "paynow": ([], ["abs.org.sg"]),
    "paylah": ([("DBS PayLah!", "sg", r"dbs bank|paylah")], ["dbs.com.sg"]),
    "youtrip": ([("YouTrip: Multi-Currency Wallet", "sg", r"you technologies|youtrip")], ["you.co"]),
    "gcash": ([("GCash", "ph", r"mynt|g-xchange|gcash")], ["gcash.com"]),
    "maya": ([("Maya", "ph", r"maya|paymaya")], ["maya.ph"]),
    "truemoney": ([("TrueMoney", "th", r"truemoney|ascend")], ["truemoney.com"]),
    "promptpay": ([("Krungthai NEXT", "th", r"krungthai"), ("SCB EASY", "th", r"siam commercial")], ["scb.co.th"]),
    "momo": ([("MoMo: Trợ Thủ Tài Chính với AI", "vn", r"m_service|momo")], ["momo.vn"]),
    "paypay": ([("PayPay", "jp", r"paypay")], ["paypay.ne.jp"]),
    "suica": ([("Suica", "jp", r"east japan|suica|jreast")], ["jreast.co.jp"]),
    "kakaopay": ([("kakaopay", "kr", r"kakaopay|kakao pay|카카오페이")], ["kakaopay.com"]),
    "naverpay": ([("네이버페이", "kr", r"naver|네이버페이")], ["pay.naver.com"]),
    "toss": ([("토스", "kr", r"viva republica|토스|toss")], ["toss.im"]),
    "paytm": ([("Paytm: Secure UPI Payments", "in", r"one97|paytm")], ["paytm.com"]),
    "phonepe": ([("PhonePe: UPI Payments, Recharge", "in", r"phonepe")], ["phonepe.com"]),
}

# Custom crisp fallback domains/queries for Indonesian toll/emoney cards or overrides
EXTRA_SITES: dict[str, list[str]] = {
    "emoney": ["https://upload.wikimedia.org/wikipedia/commons/thumb/a/ad/Bank_Mandiri_logo_2016.svg/240px-Bank_Mandiri_logo_2016.svg.png"],
    "flazz": ["https://upload.wikimedia.org/wikipedia/commons/thumb/5/5c/Bank_Central_Asia.svg/240px-Bank_Central_Asia.svg.png"],
    "brizzi": ["https://upload.wikimedia.org/wikipedia/commons/thumb/6/68/BANK_BRI_logo.svg/240px-BANK_BRI_logo.svg.png"],
    "tapcash": ["https://upload.wikimedia.org/wikipedia/id/thumb/5/55/BNI_logo.svg/240px-BNI_logo.svg.png"],
    "googlepay": ["https://upload.wikimedia.org/wikipedia/commons/thumb/f/f2/Google_Pay_Logo.svg/240px-Google_Pay_Logo.svg.png"],
    "applepay": ["https://upload.wikimedia.org/wikipedia/commons/thumb/b/b0/Apple_Pay_logo.svg/240px-Apple_Pay_logo.svg.png"],
    "paynow": ["https://upload.wikimedia.org/wikipedia/en/thumb/c/c3/PayNow_logo.svg/240px-PayNow_logo.svg.png"],
    "promptpay": ["https://upload.wikimedia.org/wikipedia/commons/thumb/c/c5/PromptPay-logo.png/240px-PromptPay-logo.png"],
    "gopay": ["https://upload.wikimedia.org/wikipedia/commons/thumb/8/86/Gopay_logo.svg/240px-Gopay_logo.svg.png"],
    "ovo": ["https://upload.wikimedia.org/wikipedia/commons/thumb/e/eb/Logo_ovo_purple.svg/240px-Logo_ovo_purple.svg.png"],
    "dana": ["https://upload.wikimedia.org/wikipedia/commons/thumb/7/72/Logo_dana_blue.svg/240px-Logo_dana_blue.svg.png"],
    "shopeepay": ["https://upload.wikimedia.org/wikipedia/commons/thumb/5/53/ShopeePay_logo.svg/240px-ShopeePay_logo.svg.png"],
    "linkaja": ["https://upload.wikimedia.org/wikipedia/commons/thumb/8/85/LinkAja.svg/240px-LinkAja.svg.png"],
    "qris": ["https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Logo_QRIS.svg/240px-Logo_QRIS.svg.png"],
}


def http_get(url: str, timeout: int = 12, retries: int = 2) -> bytes | None:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    for attempt in range(retries + 1):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                if resp.status == 200:
                    return resp.read()
                return None
        except urllib.error.HTTPError as exc:
            if exc.code in (403, 429, 503) and attempt < retries:
                time.sleep(2.5 * (attempt + 1))
                continue
            return None
        except Exception:
            if attempt < retries:
                time.sleep(1.5)
                continue
            return None
    return None


def looks_like_generic_globe(img: Image.Image) -> bool:
    # Google's fallback grey globe favicon at sz=128 is 16x16 or very low variance grey
    if img.width < 32 or img.height < 32:
        return True
    rgb = img.convert("RGBA")
    extrema = rgb.getextrema()
    # Completely flat/empty
    if extrema[3][1] == 0:
        return True
    return False


def normalize_logo(raw_bytes: bytes, prefer_pad: bool = False) -> Image.Image | None:
    try:
        im = Image.open(io.BytesIO(raw_bytes)).convert("RGBA")
    except Exception:
        return None
    if looks_like_generic_globe(im):
        return None

    target = 96
    # Trim transparent margins if rectangular/wordmark logo
    bbox = im.getbbox()
    if bbox and (im.width != im.height or prefer_pad):
        im = im.crop(bbox)

    if im.width == im.height and not prefer_pad:
        return im.resize((target, target), Image.Resampling.LANCZOS)

    # Fit inside 84x84 centered on 96x96 white canvas for wordmarks / transparent marks
    canvas = Image.new("RGBA", (target, target), (255, 255, 255, 255))
    inner = 80
    scale = min(inner / im.width, inner / im.height)
    nw = max(1, round(im.width * scale))
    nh = max(1, round(im.height * scale))
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
    x = (target - nw) // 2
    y = (target - nh) // 2
    canvas.paste(resized, (x, y), resized)
    return canvas


def fetch_from_itunes(term: str, country: str, allow_re: str) -> Image.Image | None:
    time.sleep(1.2)
    url = f"https://itunes.apple.com/search?term={urllib.parse.quote(term)}&country={country}&entity=software&limit=5"
    raw = http_get(url)
    if not raw:
        return None
    try:
        results = json.loads(raw).get("results", [])
    except Exception:
        return None
    pattern = re.compile(allow_re, re.IGNORECASE)
    for r in results:
        hay = f"{r.get('trackName', '')} {r.get('sellerName', '')}"
        if not pattern.search(hay):
            continue
        art = r.get("artworkUrl100") or r.get("artworkUrl60")
        if not art:
            continue
        hi = art.replace("100x100bb", "256x256bb").replace("60x60bb", "256x256bb")
        img_bytes = http_get(hi)
        if not img_bytes:
            continue
        img = normalize_logo(img_bytes, prefer_pad=False)
        if img:
            return img
    return None


def fetch_from_url(url: str, pad: bool = True) -> Image.Image | None:
    raw = http_get(url)
    if not raw:
        return None
    return normalize_logo(raw, prefer_pad=pad)


def fetch_one(code: str) -> tuple[str, str, Image.Image | None]:
    itunes_list, domains = SPECS[code]

    # Try iTunes App Store official app icon first
    for term, country, allow_re in itunes_list:
        img = fetch_from_itunes(term, country, allow_re)
        if img:
            return (code, f"itunes:{country}:{term}", img)

    # Try EXTRA_SITES fallback
    for url in EXTRA_SITES.get(code, []):
        img = fetch_from_url(url, pad=True)
        if img:
            return (code, f"extra:{url.split('/')[-1]}", img)

    # Try official domain Google S2 high-res favicon then apple-touch-icon
    for dom in domains:
        for url, pad in (
            (f"https://www.google.com/s2/favicons?domain={dom}&sz=128", True),
            (f"https://{dom}/apple-touch-icon.png", True),
            (f"https://www.{dom}/apple-touch-icon.png", True),
        ):
            img = fetch_from_url(url, pad=pad)
            if img:
                return (code, f"domain:{dom}", img)

    return (code, "MISSING", None)


def parse_theme_codes() -> tuple[list[tuple[str, str]], list[tuple[str, str]]]:
    text = (ROOT / "constants" / "theme.ts").read_text(encoding="utf-8")
    banks_block = re.search(r"export const BANK_PROVIDERS: ProviderOption\[\] = \[(.*?)\];", text, re.S)
    ewallets_block = re.search(r"export const EWALLET_PROVIDERS: ProviderOption\[\] = \[(.*?)\];", text, re.S)
    assert banks_block and ewallets_block
    pair_re = re.compile(r"code:\s*'([^']+)',\s*name:\s*(['\"])(.*?)\2")
    banks = [(m.group(1), m.group(3)) for m in pair_re.finditer(banks_block.group(1))]
    ewallets = [(m.group(1), m.group(3)) for m in pair_re.finditer(ewallets_block.group(1))]
    return banks, ewallets


def make_sheet(items: list[tuple[str, str]], out_path: Path, cols: int = 8) -> None:
    cell_w, cell_h = 150, 140
    rows = (len(items) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cell_w + 20, rows * cell_h + 20), (243, 243, 250))
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default()
    for idx, (code, name) in enumerate(items):
        r, c = divmod(idx, cols)
        x0 = 10 + c * cell_w
        y0 = 10 + r * cell_h
        draw.rounded_rectangle([x0 + 4, y0 + 4, x0 + cell_w - 4, y0 + cell_h - 4], radius=12, fill=(255, 255, 255), outline=(225, 225, 236))
        png_path = OUT_DIR / f"{code}.png"
        if png_path.exists():
            icon = Image.open(png_path).convert("RGBA").resize((72, 72), Image.Resampling.LANCZOS)
            sheet.paste(icon, (x0 + (cell_w - 72) // 2, y0 + 14), icon)
        draw.text((x0 + 10, y0 + 94), code[:18], fill=(22, 22, 46), font=font)
        draw.text((x0 + 10, y0 + 110), name[:18], fill=(95, 95, 120), font=font)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path)


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    banks, ewallets = parse_theme_codes()
    all_items = banks + ewallets
    missing_specs = [c for c, _ in all_items if c not in SPECS]
    if missing_specs:
        print("Missing specs:", missing_specs)
        return 1

    only = set(sys.argv[1:])
    targets = [c for c, _ in all_items if (not only or c in only)]

    failures: list[str] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        for code, source, img in pool.map(fetch_one, targets):
            if img is None:
                failures.append(code)
                print(f"FAIL {code}")
            else:
                img.save(OUT_DIR / f"{code}.png", format="PNG", optimize=True)
                print(f"OK   {code:16s} <- {source}")

    # Generate lib/providerLogoAssets.ts
    lines = [
        "import type { ImageSourcePropType } from 'react-native';",
        "",
        "/** Bundled official logos for every bank and e-wallet provider in constants/theme.ts. */",
        "export const PROVIDER_LOGO_ASSETS: Record<string, ImageSourcePropType> = {",
    ]
    for code, _ in all_items:
        lines.append(f"  '{code}': require('../assets/providers/{code}.png'),")
    lines.append("};")
    lines.append("")
    ASSETS_TS.write_text("\n".join(lines), encoding="utf-8")

    make_sheet(banks, SCRATCH_DIR / "banks-sheet.png")
    make_sheet(ewallets, SCRATCH_DIR / "ewallets-sheet.png")
    print(f"\nDone: {len(targets) - len(failures)}/{len(targets)} succeeded. Failures: {failures}")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
