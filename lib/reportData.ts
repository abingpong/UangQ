import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { Platform } from 'react-native';
import {
  buildReport,
  reportCsv,
  reportDateFields,
  type RawReportTransaction,
  type ReportPeriod,
  type ReportRange,
  type ReportTransaction,
} from './report';
import { fetchAllTransactions, fetchWallets } from './financeData';
import type { Transaction } from './financeData';
import { fetchTransferFees } from './toolsData';

type ReportAccount = { id: string; name: string; type: string; provider_code: string | null };

export async function fetchReportAccounts(userId: string, signal?: AbortSignal, force?: boolean): Promise<ReportAccount[]> {
  const wallets = await fetchWallets(userId, signal, { force });
  return wallets
    .map(({ id, name, type, provider_code }) => ({ id, name, type, provider_code }))
    .sort((a, b) => a.name.localeCompare(b.name, 'id-ID'));
}

export async function fetchReport(
  userId: string,
  accountId: string | null,
  period: ReportPeriod,
  range: ReportRange,
  _signal?: AbortSignal,
  force?: boolean,
) {
  const [rows, fees] = await Promise.all([
    fetchAllTransactions(userId, { accountId, from: range.start, to: range.end }, { force }),
    // Transfer admin fees are real expenses; a failure here must not hide the report.
    fetchTransferFees(userId, { from: range.start, to: range.end, accountId }).catch(() => [] as Transaction[]),
  ]);
  const transactions: RawReportTransaction[] = [...rows, ...fees].flatMap((row) => row.transaction_date
    ? [{ id: row.id, transaction_date: row.transaction_date, amount: row.amount, notes: row.notes, accounts: row.accounts, categories: row.categories }]
    : []);
  return { ...buildReport(transactions, period, range), accountId, period, range };
}

export async function exportReportCsv(transactions: ReportTransaction[], range: ReportRange) {
  const { from, to } = reportDateFields(range);
  const filename = `uangq-laporan-${from}_${to}.csv`;
  const csv = reportCsv(transactions);

  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    try {
      link.click();
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return true;
  }

  if (!(await isAvailableAsync())) return false;

  const folder = new Directory(Paths.cache, 'uangq-reports', String(Date.now()));
  folder.create({ intermediates: true });
  const file = new File(folder, filename);
  file.create();
  file.write(csv);
  await shareAsync(file.uri, {
    dialogTitle: 'Simpan laporan CSV',
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
  });
  return true;
}
