// UangQ Premium Theme System
export const COLORS = {
  // Backgrounds
  bgPrimary: '#0a0e27',
  bgCard: '#141937',
  bgInput: '#1c2145',
  bgTabBar: '#0d1130',
  bgModal: '#0c0f2a',

  // Gradients
  gradientStart: '#6c5ce7',
  gradientEnd: '#a29bfe',
  gradientMid: '#7f6ef0',

  // Text
  textPrimary: '#edf0ff',
  textSecondary: '#8b8db0',
  textMuted: '#5a5c7a',

  // Accents
  green: '#00e676',
  greenBg: 'rgba(0, 230, 118, 0.12)',
  red: '#ff6b6b',
  redBg: 'rgba(255, 107, 107, 0.12)',
  blue: '#74b9ff',
  blueBright: '#0984e3',
  purple: '#6c5ce7',
  purpleLight: '#a29bfe',
  yellow: '#fdcb6e',
  orange: '#e17055',
  cyan: '#00cec9',

  // Borders
  border: '#232850',
  borderLight: '#2d3566',

  // Tab
  tabActive: '#6c5ce7',
  tabInactive: '#5a5c7a',
};

// Provider logos as styled text (reliable, no external dependency)
export const PROVIDER_LOGOS: Record<string, { emoji: string; color: string }> = {
  // Banks
  'bca': { emoji: '🏦', color: '#0060af' },
  'mandiri': { emoji: '🏦', color: '#003d79' },
  'bni': { emoji: '🏦', color: '#f15a22' },
  'bri': { emoji: '🏦', color: '#00529c' },
  'jago': { emoji: '🏦', color: '#6c5ce7' },
  'seabank': { emoji: '🏦', color: '#00b894' },
  'bsi': { emoji: '🏦', color: '#00695c' },
  // E-Wallets
  'gopay': { emoji: '💚', color: '#00aa13' },
  'ovo': { emoji: '💜', color: '#4c3494' },
  'dana': { emoji: '💙', color: '#108ee9' },
  'shopeepay': { emoji: '🧡', color: '#ee4d2d' },
  'linkaja': { emoji: '❤️', color: '#e2231a' },
  // Others
  'cash': { emoji: '💵', color: '#00e676' },
  'investment': { emoji: '📈', color: '#fdcb6e' },
};

export const EXPENSE_CATEGORIES = [
  { name: 'Makanan & Minuman', icon: '🍔', type: 'expense' },
  { name: 'Transportasi', icon: '🚗', type: 'expense' },
  { name: 'Belanja', icon: '🛍️', type: 'expense' },
  { name: 'Jajan', icon: '🍿', type: 'expense' },
  { name: 'Jalan-jalan', icon: '✈️', type: 'expense' },
  { name: 'Akademik', icon: '📚', type: 'expense' },
  { name: 'Tagihan', icon: '💡', type: 'expense' },
  { name: 'Kesehatan', icon: '⚕️', type: 'expense' },
  { name: 'Hiburan', icon: '🎬', type: 'expense' },
  { name: 'Kecantikan', icon: '💄', type: 'expense' },
  { name: 'Olahraga', icon: '⚽', type: 'expense' },
  { name: 'Lainnya', icon: '📦', type: 'expense' },
];

export const INCOME_CATEGORIES = [
  { name: 'Gaji', icon: '💰', type: 'income' },
  { name: 'Bonus', icon: '🎉', type: 'income' },
  { name: 'Investasi', icon: '📈', type: 'income' },
  { name: 'Uang Saku', icon: '💵', type: 'income' },
  { name: 'Freelance', icon: '💻', type: 'income' },
  { name: 'Hadiah', icon: '🎁', type: 'income' },
  { name: 'Lainnya', icon: '📥', type: 'income' },
];

export type ProviderRegion = 'id' | 'intl';

export interface ProviderOption {
  code: string;
  name: string;
  region: ProviderRegion;
  country?: string;
  keywords?: string;
}

export const BANK_PROVIDERS: ProviderOption[] = [
  // Indonesia
  { code: 'bca', name: 'BCA', region: 'id', country: 'Indonesia', keywords: 'bank central asia' },
  { code: 'mandiri', name: 'Bank Mandiri', region: 'id', country: 'Indonesia', keywords: 'livin' },
  { code: 'bri', name: 'BRI', region: 'id', country: 'Indonesia', keywords: 'brimo bank rakyat indonesia' },
  { code: 'bni', name: 'BNI', region: 'id', country: 'Indonesia', keywords: 'wondr bank negara indonesia' },
  { code: 'bsi', name: 'BSI', region: 'id', country: 'Indonesia', keywords: 'bank syariah indonesia' },
  { code: 'jago', name: 'Bank Jago', region: 'id', country: 'Indonesia', keywords: 'jago syariah' },
  { code: 'seabank', name: 'SeaBank', region: 'id', country: 'Indonesia', keywords: 'shopee bank' },
  { code: 'blu', name: 'blu by BCA Digital', region: 'id', country: 'Indonesia', keywords: 'bca digital blu' },
  { code: 'jenius', name: 'Jenius', region: 'id', country: 'Indonesia', keywords: 'btpn smbc indonesia' },
  { code: 'cimb', name: 'CIMB Niaga', region: 'id', country: 'Indonesia', keywords: 'octo mobile' },
  { code: 'permata', name: 'Bank Permata', region: 'id', country: 'Indonesia', keywords: 'permata mobile' },
  { code: 'danamon', name: 'Bank Danamon', region: 'id', country: 'Indonesia', keywords: 'd-bank' },
  { code: 'btn', name: 'BTN', region: 'id', country: 'Indonesia', keywords: 'bank tabungan negara' },
  { code: 'ocbc-id', name: 'OCBC Indonesia', region: 'id', country: 'Indonesia', keywords: 'ocbc nisp nyala' },
  { code: 'mega', name: 'Bank Mega', region: 'id', country: 'Indonesia', keywords: 'm-smile' },
  { code: 'maybank-id', name: 'Maybank Indonesia', region: 'id', country: 'Indonesia', keywords: 'm2u' },
  { code: 'panin', name: 'Bank Panin', region: 'id', country: 'Indonesia' },
  { code: 'sinarmas', name: 'Bank Sinarmas', region: 'id', country: 'Indonesia' },
  { code: 'muamalat', name: 'Bank Muamalat', region: 'id', country: 'Indonesia', keywords: 'syariah' },
  { code: 'uob-id', name: 'UOB Indonesia', region: 'id', country: 'Indonesia', keywords: 'tmrw' },
  { code: 'dbs-id', name: 'DBS / Digibank', region: 'id', country: 'Indonesia', keywords: 'digibank' },
  { code: 'hsbc-id', name: 'HSBC Indonesia', region: 'id', country: 'Indonesia' },
  { code: 'allo', name: 'Allo Bank', region: 'id', country: 'Indonesia' },
  { code: 'bnc', name: 'Bank Neo Commerce (BNC)', region: 'id', country: 'Indonesia', keywords: 'neobank' },
  { code: 'linebank', name: 'LINE Bank', region: 'id', country: 'Indonesia', keywords: 'hana bank' },
  { code: 'krom', name: 'Krom Bank', region: 'id', country: 'Indonesia' },
  { code: 'superbank', name: 'Superbank', region: 'id', country: 'Indonesia' },
  { code: 'saqu', name: 'Bank Saqu', region: 'id', country: 'Indonesia' },
  { code: 'hibank', name: 'hibank', region: 'id', country: 'Indonesia' },
  { code: 'bjb', name: 'Bank BJB', region: 'id', country: 'Indonesia', keywords: 'jawa barat banten' },
  { code: 'dki', name: 'Bank DKI', region: 'id', country: 'Indonesia', keywords: 'jakarta jakone' },
  { code: 'jateng', name: 'Bank Jateng', region: 'id', country: 'Indonesia', keywords: 'jawa tengah' },
  { code: 'jatim', name: 'Bank Jatim', region: 'id', country: 'Indonesia', keywords: 'jawa timur' },
  // Internasional
  { code: 'wise', name: 'Wise', region: 'intl', country: 'Global', keywords: 'transferwise multi currency' },
  { code: 'revolut', name: 'Revolut', region: 'intl', country: 'Global', keywords: 'uk eropa global' },
  { code: 'payoneer', name: 'Payoneer', region: 'intl', country: 'Global', keywords: 'freelance usd' },
  { code: 'hsbc', name: 'HSBC', region: 'intl', country: 'Global', keywords: 'uk hongkong internasional' },
  { code: 'scb', name: 'Standard Chartered', region: 'intl', country: 'Global', keywords: 'stanchart' },
  { code: 'citi', name: 'Citibank', region: 'intl', country: 'Global', keywords: 'us amerika' },
  { code: 'dbs-sg', name: 'DBS / POSB', region: 'intl', country: 'Singapura', keywords: 'singapore sg' },
  { code: 'ocbc-sg', name: 'OCBC Singapore', region: 'intl', country: 'Singapura', keywords: 'singapore sg' },
  { code: 'uob-sg', name: 'UOB Singapore', region: 'intl', country: 'Singapura', keywords: 'singapore sg' },
  { code: 'maybank-my', name: 'Maybank', region: 'intl', country: 'Malaysia', keywords: 'mae my' },
  { code: 'cimb-my', name: 'CIMB', region: 'intl', country: 'Malaysia', keywords: 'clicks my' },
  { code: 'publicbank-my', name: 'Public Bank', region: 'intl', country: 'Malaysia', keywords: 'pbe my' },
  { code: 'rhb-my', name: 'RHB Bank', region: 'intl', country: 'Malaysia', keywords: 'my' },
  { code: 'mufg', name: 'MUFG Bank', region: 'intl', country: 'Jepang', keywords: 'mitsubishi ufj japan jp' },
  { code: 'smbc', name: 'SMBC', region: 'intl', country: 'Jepang', keywords: 'sumitomo mitsui olive japan jp' },
  { code: 'mizuho', name: 'Mizuho Bank', region: 'intl', country: 'Jepang', keywords: 'japan jp' },
  { code: 'rakuten-bank', name: 'Rakuten Bank', region: 'intl', country: 'Jepang', keywords: 'japan jp' },
  { code: 'commbank', name: 'CommBank', region: 'intl', country: 'Australia', keywords: 'commonwealth au' },
  { code: 'anz', name: 'ANZ', region: 'intl', country: 'Australia', keywords: 'au nz' },
  { code: 'nab', name: 'NAB', region: 'intl', country: 'Australia', keywords: 'national australia bank au' },
  { code: 'westpac', name: 'Westpac', region: 'intl', country: 'Australia', keywords: 'au' },
  { code: 'chase', name: 'Chase', region: 'intl', country: 'AS', keywords: 'jpmorgan usa amerika' },
  { code: 'bofa', name: 'Bank of America', region: 'intl', country: 'AS', keywords: 'bofa usa amerika' },
  { code: 'wellsfargo', name: 'Wells Fargo', region: 'intl', country: 'AS', keywords: 'usa amerika' },
  { code: 'capitalone', name: 'Capital One', region: 'intl', country: 'AS', keywords: 'usa amerika' },
  { code: 'mercury', name: 'Mercury', region: 'intl', country: 'AS', keywords: 'startup usd usa' },
  { code: 'barclays', name: 'Barclays', region: 'intl', country: 'Inggris', keywords: 'uk london' },
  { code: 'monzo', name: 'Monzo', region: 'intl', country: 'Inggris', keywords: 'uk london' },
  { code: 'starling', name: 'Starling Bank', region: 'intl', country: 'Inggris', keywords: 'uk london' },
  { code: 'lloyds', name: 'Lloyds Bank', region: 'intl', country: 'Inggris', keywords: 'uk' },
  { code: 'n26', name: 'N26', region: 'intl', country: 'Eropa', keywords: 'jerman eu euro' },
  { code: 'bunq', name: 'bunq', region: 'intl', country: 'Eropa', keywords: 'belanda eu euro' },
  { code: 'ing', name: 'ING', region: 'intl', country: 'Eropa', keywords: 'belanda eu euro' },
  { code: 'santander', name: 'Santander', region: 'intl', country: 'Eropa', keywords: 'spanyol uk eu' },
  { code: 'deutsche', name: 'Deutsche Bank', region: 'intl', country: 'Jerman', keywords: 'germany eu' },
  { code: 'bnp', name: 'BNP Paribas', region: 'intl', country: 'Prancis', keywords: 'france eu' },
  { code: 'ubs', name: 'UBS', region: 'intl', country: 'Swiss', keywords: 'switzerland' },
];

export const EWALLET_PROVIDERS: ProviderOption[] = [
  // Indonesia
  { code: 'gopay', name: 'GoPay', region: 'id', country: 'Indonesia', keywords: 'gojek' },
  { code: 'ovo', name: 'OVO', region: 'id', country: 'Indonesia', keywords: 'grab' },
  { code: 'dana', name: 'DANA', region: 'id', country: 'Indonesia' },
  { code: 'shopeepay', name: 'ShopeePay', region: 'id', country: 'Indonesia', keywords: 'spay shopee' },
  { code: 'linkaja', name: 'LinkAja', region: 'id', country: 'Indonesia', keywords: 'syariah' },
  { code: 'astrapay', name: 'AstraPay', region: 'id', country: 'Indonesia' },
  { code: 'isaku', name: 'i.saku', region: 'id', country: 'Indonesia', keywords: 'indomaret' },
  { code: 'doku', name: 'DOKU', region: 'id', country: 'Indonesia' },
  { code: 'sakuku', name: 'Sakuku', region: 'id', country: 'Indonesia', keywords: 'bca' },
  { code: 'motionpay', name: 'MotionPay', region: 'id', country: 'Indonesia' },
  { code: 'emoney', name: 'Mandiri e-Money', region: 'id', country: 'Indonesia', keywords: 'kartu tol' },
  { code: 'flazz', name: 'BCA Flazz', region: 'id', country: 'Indonesia', keywords: 'kartu tol' },
  { code: 'brizzi', name: 'BRIZZI', region: 'id', country: 'Indonesia', keywords: 'bri kartu tol' },
  { code: 'tapcash', name: 'BNI TapCash', region: 'id', country: 'Indonesia', keywords: 'bni kartu tol' },
  // Internasional
  { code: 'paypal', name: 'PayPal', region: 'intl', country: 'Global', keywords: 'usd global' },
  { code: 'applepay', name: 'Apple Pay', region: 'intl', country: 'Global', keywords: 'iphone ios' },
  { code: 'googlepay', name: 'Google Pay', region: 'intl', country: 'Global', keywords: 'gpay android' },
  { code: 'skrill', name: 'Skrill', region: 'intl', country: 'Global' },
  { code: 'neteller', name: 'Neteller', region: 'intl', country: 'Global' },
  { code: 'airtm', name: 'AirTM', region: 'intl', country: 'Global' },
  { code: 'klarna', name: 'Klarna', region: 'intl', country: 'Global' },
  { code: 'venmo', name: 'Venmo', region: 'intl', country: 'AS', keywords: 'usa amerika' },
  { code: 'cashapp', name: 'Cash App', region: 'intl', country: 'AS', keywords: 'usa amerika' },
  { code: 'zelle', name: 'Zelle', region: 'intl', country: 'AS', keywords: 'usa amerika' },
  { code: 'alipay', name: 'Alipay', region: 'intl', country: 'Tiongkok', keywords: 'china cina' },
  { code: 'wechatpay', name: 'WeChat Pay', region: 'intl', country: 'Tiongkok', keywords: 'china cina weixin' },
  { code: 'grabpay', name: 'GrabPay', region: 'intl', country: 'Asia Tenggara', keywords: 'sg my sea' },
  { code: 'tng', name: "Touch 'n Go eWallet", region: 'intl', country: 'Malaysia', keywords: 'tng my' },
  { code: 'boost', name: 'Boost', region: 'intl', country: 'Malaysia', keywords: 'my' },
  { code: 'paynow', name: 'PayNow', region: 'intl', country: 'Singapura', keywords: 'singapore sg' },
  { code: 'paylah', name: 'DBS PayLah!', region: 'intl', country: 'Singapura', keywords: 'singapore sg' },
  { code: 'youtrip', name: 'YouTrip', region: 'intl', country: 'Singapura', keywords: 'travel multi currency sg' },
  { code: 'gcash', name: 'GCash', region: 'intl', country: 'Filipina', keywords: 'philippines ph' },
  { code: 'maya', name: 'Maya', region: 'intl', country: 'Filipina', keywords: 'paymaya philippines ph' },
  { code: 'truemoney', name: 'TrueMoney', region: 'intl', country: 'Thailand', keywords: 'th' },
  { code: 'promptpay', name: 'PromptPay', region: 'intl', country: 'Thailand', keywords: 'th' },
  { code: 'momo', name: 'MoMo', region: 'intl', country: 'Vietnam', keywords: 'vn' },
  { code: 'paypay', name: 'PayPay', region: 'intl', country: 'Jepang', keywords: 'japan jp' },
  { code: 'suica', name: 'Suica / Pasmo', region: 'intl', country: 'Jepang', keywords: 'icoca japan jp' },
  { code: 'kakaopay', name: 'KakaoPay', region: 'intl', country: 'Korea Selatan', keywords: 'korea kr' },
  { code: 'naverpay', name: 'Naver Pay', region: 'intl', country: 'Korea Selatan', keywords: 'korea kr' },
  { code: 'toss', name: 'Toss', region: 'intl', country: 'Korea Selatan', keywords: 'korea kr' },
  { code: 'paytm', name: 'Paytm', region: 'intl', country: 'India', keywords: 'upi in' },
  { code: 'phonepe', name: 'PhonePe', region: 'intl', country: 'India', keywords: 'upi in' },
];

const ALL_PROVIDERS = [...BANK_PROVIDERS, ...EWALLET_PROVIDERS];

const PROVIDER_BY_CODE = new Map<string, ProviderOption>();
const PROVIDER_BY_KEY = new Map<string, ProviderOption>();
const PROVIDER_SEARCH_HAYSTACK = new Map<ProviderOption, string>();

const indexProviderKey = (key: string, item: ProviderOption) => {
  if (key && !PROVIDER_BY_KEY.has(key)) PROVIDER_BY_KEY.set(key, item);
};

for (const item of ALL_PROVIDERS) {
  PROVIDER_BY_CODE.set(item.code, item);
  const itemName = item.name.toLowerCase();
  const itemStripped = itemName.replace(/^bank\s+/, '');
  indexProviderKey(itemName, item);
  indexProviderKey(item.code.toLowerCase(), item);
  indexProviderKey(itemStripped, item);
  PROVIDER_SEARCH_HAYSTACK.set(
    item,
    `${item.name}\0${item.code}\0${item.country ?? ''}\0${item.keywords ?? ''}`.toLowerCase(),
  );
}

export function findProvider(code: string | null | undefined): ProviderOption | undefined {
  if (!code) return undefined;
  return PROVIDER_BY_CODE.get(code);
}

/** Resolves a provider by `providerCode` first, falling back to an exact wallet-name match for legacy wallets. */
export function resolveProvider(
  providerCode: string | null | undefined,
  walletName?: string | null,
): ProviderOption | undefined {
  const byCode = findProvider(providerCode);
  if (byCode) return byCode;
  const normalized = walletName?.trim().toLowerCase();
  if (!normalized) return undefined;
  const stripped = normalized.replace(/^bank\s+/, '');
  return PROVIDER_BY_KEY.get(normalized) ?? PROVIDER_BY_KEY.get(stripped);
}

export function filterProviders(
  list: readonly ProviderOption[],
  region: ProviderRegion | 'all',
  query: string,
): ProviderOption[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return region === 'all' ? [...list] : list.filter((item) => item.region === region);
  }
  return list.filter((item) => {
    const haystack = PROVIDER_SEARCH_HAYSTACK.get(item)
      ?? `${item.name}\0${item.code}\0${item.country ?? ''}\0${item.keywords ?? ''}`.toLowerCase();
    return haystack.includes(needle);
  });
}
