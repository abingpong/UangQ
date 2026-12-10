export type NativeUpdateStatus = 'unsupported' | 'up-to-date' | 'downloaded' | 'error';

export interface ApkReleaseInfo {
  version: string;
  versionCode?: number;
  downloadUrl: string;
  notes: string[];
  mandatory: boolean;
}

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)$/i;

function parseSemverTuple(raw: string): readonly [number, number, number] | null {
  const match = SEMVER_RE.exec(raw.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function canCheckNativeUpdates(params: {
  platform: string;
  isDev: boolean;
  updatesEnabled: boolean;
}): boolean {
  return params.platform !== 'web' && !params.isDev && params.updatesEnabled;
}

export function shouldThrottleUpdateCheck(
  lastCheckedAt: number,
  now: number,
  intervalMs = 300_000,
): boolean {
  if (lastCheckedAt <= 0) return false;
  return now - lastCheckedAt < intervalMs;
}

/** Compares two X.Y.Z semver strings, returning 1 if a > b, -1 if a < b, and 0 if equal or invalid. */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemverTuple(a);
  const pb = parseSemverTuple(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

/** Returns true strictly when remoteVersion is a newer semver than installedVersion. */
export function isRemoteReleaseNewer(installedVersion: string, remoteVersion: string): boolean {
  return compareSemver(remoteVersion, installedVersion) > 0;
}

/** Validates and normalizes an APK release manifest JSON object. */
export function parseApkReleaseManifest(raw: unknown): ApkReleaseInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.version !== 'string') return null;
  const parsedVer = parseSemverTuple(obj.version);
  if (!parsedVer) return null;
  const version = `${parsedVer[0]}.${parsedVer[1]}.${parsedVer[2]}`;

  if (typeof obj.downloadUrl !== 'string') return null;
  const downloadUrl = obj.downloadUrl.trim();
  if (!/^https:\/\/[^\s]+$/i.test(downloadUrl)) return null;

  let versionCode: number | undefined;
  if (typeof obj.versionCode === 'number' && Number.isInteger(obj.versionCode) && obj.versionCode > 0) {
    versionCode = obj.versionCode;
  }

  const notes = Array.isArray(obj.notes)
    ? obj.notes
      .filter((item): item is string => typeof item === 'string')
      .map((line) => line.replace(/\s+/g, ' ').trim().slice(0, 140))
      .filter(Boolean)
      .slice(0, 5)
    : [];

  const mandatory = typeof obj.mandatory === 'boolean' ? obj.mandatory : false;

  return {
    version,
    ...(versionCode !== undefined ? { versionCode } : {}),
    downloadUrl,
    notes,
    mandatory,
  };
}

/** Determines whether to present the in-app APK download modal. */
export function shouldShowApkUpdatePrompt(params: {
  installedVersion: string;
  release: ApkReleaseInfo | null;
  dismissedVersion?: string | null;
  manual?: boolean;
}): boolean {
  const { installedVersion, release, dismissedVersion, manual } = params;
  if (!release) return false;
  if (!isRemoteReleaseNewer(installedVersion, release.version)) return false;
  if (manual || release.mandatory) return true;
  return dismissedVersion !== release.version;
}
