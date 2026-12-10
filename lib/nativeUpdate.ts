import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Updates from 'expo-updates';
import appConfig from '../app.json';
import {
  canCheckNativeUpdates,
  parseApkReleaseManifest,
  type ApkReleaseInfo,
  type NativeUpdateStatus,
} from './nativeUpdateRules';

export {
  canCheckNativeUpdates,
  compareSemver,
  isRemoteReleaseNewer,
  parseApkReleaseManifest,
  shouldShowApkUpdatePrompt,
  shouldThrottleUpdateCheck,
  type ApkReleaseInfo,
  type NativeUpdateStatus,
} from './nativeUpdateRules';

export const DEFAULT_APK_RELEASE_URL = 'https://uangq-bqz8b.firebaseapp.com/downloads/latest.json';
const DISMISSED_APK_KEY = 'uangq_dismissed_apk_version';
const FETCH_TIMEOUT_MS = 8_000;

export function isNativeUpdateSupported(): boolean {
  return canCheckNativeUpdates({
    platform: Platform.OS,
    isDev: typeof __DEV__ !== 'undefined' ? __DEV__ : false,
    updatesEnabled: Updates.isEnabled,
  });
}

export function getInstalledAppVersion(): string {
  const runtime = typeof Updates.runtimeVersion === 'string' ? Updates.runtimeVersion.trim() : '';
  if (/^\d+\.\d+\.\d+$/.test(runtime)) return runtime;
  const fallback = (appConfig as { expo?: { version?: string } })?.expo?.version?.trim();
  return fallback && /^\d+\.\d+\.\d+$/.test(fallback) ? fallback : '1.0.0';
}

export async function fetchLatestApkRelease(force = false): Promise<ApkReleaseInfo | null> {
  if (!force && Platform.OS !== 'android') return null;
  const url = process.env.EXPO_PUBLIC_APK_RELEASE_URL?.trim() || DEFAULT_APK_RELEASE_URL;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!res.ok) return null;
    const raw: unknown = await res.json();
    return parseApkReleaseManifest(raw);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function getDismissedApkVersion(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(DISMISSED_APK_KEY);
  } catch {
    return null;
  }
}

export async function setDismissedApkVersion(version: string): Promise<void> {
  try {
    await AsyncStorage.setItem(DISMISSED_APK_KEY, version);
  } catch {
    // Ignore storage write errors.
  }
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
