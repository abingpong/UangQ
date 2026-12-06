import { memo } from 'react';
import { View } from 'react-native';
import { Choice, financeStyles } from './FinanceUI';
import { ProviderLogo } from './ProviderLogo';
import { resolveProvider } from '../constants/theme';
import { walletColor } from '../context/ThemeContext';
import type { Wallet } from '../lib/financeData';

/** One selectable chip per wallet, with its official logo and a stable colour swatch. */
export const WalletChoices = memo(function WalletChoices({ wallets, allWallets, selectedId, disabledId, disabled, onSelect }: {
  wallets: readonly Wallet[];
  /** Full list (archived included) so swatch colours match the rest of the app. Defaults to `wallets`. */
  allWallets?: readonly Wallet[];
  selectedId: string;
  /** A wallet that cannot be picked here, e.g. the one already chosen as the source. */
  disabledId?: string;
  disabled?: boolean;
  onSelect: (id: string) => void;
}) {
  const palette = allWallets ?? wallets;
  return (
    <View style={financeStyles.choices}>
      {wallets.map((wallet) => {
        const provider = resolveProvider(wallet.provider_code, wallet.name);
        return (
          <Choice
            key={wallet.id}
            swatch={walletColor(palette.findIndex((item) => item.id === wallet.id))}
            leading={provider ? <ProviderLogo code={provider.code} size={22} /> : undefined}
            label={wallet.name}
            selected={selectedId === wallet.id}
            disabled={disabled || wallet.id === disabledId}
            onPress={() => onSelect(wallet.id)}
          />
        );
      })}
    </View>
  );
});
