export type AppCheckProviderKind = 'v3' | 'enterprise';

export interface AppCheckConfig {
  enabled: boolean;
  siteKey: string;
  provider: AppCheckProviderKind;
  debugToken: string | boolean | null;
}

function isLocalhost(hostname?: string): boolean {
  const host = hostname?.trim().toLowerCase() ?? '';
  return host === 'localhost' || host === '127.0.0.1';
}

export function resolveAppCheckConfig(
  env: { siteKey?: string; provider?: string; debugToken?: string },
  hostname?: string,
): AppCheckConfig {
  const siteKey = env.siteKey?.trim() ?? '';
  const enabled = Boolean(siteKey);
  const provider: AppCheckProviderKind = env.provider?.trim().toLowerCase() === 'enterprise' ? 'enterprise' : 'v3';

  let debugToken: string | boolean | null = null;
  if (enabled && isLocalhost(hostname)) {
    const rawDebug = env.debugToken?.trim() ?? '';
    if (rawDebug) {
      debugToken = rawDebug.toLowerCase() === 'true' ? true : rawDebug;
    }
  }

  return { enabled, siteKey, provider, debugToken };
}
