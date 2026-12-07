import { Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { canCheckNativeUpdates, type NativeUpdateStatus } from './nativeUpdateRules';

export {
  canCheckNativeUpdates,
  shouldThrottleUpdateCheck,
  type NativeUpdateStatus,
} from './nativeUpdateRules';

export function isNativeUpdateSupported(): boolean {
  return canCheckNativeUpdates({
    platform: Platform.OS,
    isDev: typeof __DEV__ !== 'undefined' ? __DEV__ : false,
    updatesEnabled: Updates.isEnabled,
  });
}

export async function checkAndFetchNativeUpdate(): Promise<NativeUpdateStatus> {
  if (!isNativeUpdateSupported()) return 'unsupported';
  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) return 'up-to-date';
    const fetched = await Updates.fetchUpdateAsync();
    return fetched.isNew ? 'downloaded' : 'up-to-date';
  } catch {
    return 'error';
  }
}

export async function applyNativeUpdate(): Promise<void> {
  if (!isNativeUpdateSupported()) return;
  await Updates.reloadAsync();
}
