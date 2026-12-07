export type BiometricKind = 'fingerprint' | 'face' | 'iris' | 'biometric';
export type BiometricAuthResult = 'ok' | 'cancelled' | 'failed';

export interface BiometricAvailability {
  available: boolean;
  kind: BiometricKind;
}

const DEFAULT_AUTH_TYPES = {
  FINGERPRINT: 1,
  FACIAL_RECOGNITION: 2,
  IRIS: 3,
} as const;

const CANCELLED_ERRORS = new Set([
  'user_cancel',
  'system_cancel',
  'app_cancel',
  'user_fallback',
]);

/** Resolves the primary biometric modality from Expo LocalAuthentication types. */
export function resolveBiometricKind(
  types: readonly number[],
  constants: { FINGERPRINT?: number; FACIAL_RECOGNITION?: number; IRIS?: number } = DEFAULT_AUTH_TYPES,
): BiometricKind {
  const fingerprint = constants.FINGERPRINT ?? DEFAULT_AUTH_TYPES.FINGERPRINT;
  const face = constants.FACIAL_RECOGNITION ?? DEFAULT_AUTH_TYPES.FACIAL_RECOGNITION;
  const iris = constants.IRIS ?? DEFAULT_AUTH_TYPES.IRIS;

  const hasFingerprint = types.includes(fingerprint);
  const hasFace = types.includes(face);
  const hasIris = types.includes(iris);

  if (hasFace && !hasFingerprint) return 'face';
  if (hasFingerprint) return 'fingerprint';
  if (hasIris) return 'iris';
  return 'biometric';
}

/** Returns true only when PIN lock is active and biometric unlock is available and enabled. */
export function canUseBiometricUnlock(params: {
  pinEnabled: boolean;
  biometricAvailable: boolean;
  biometricEnabled: boolean;
}): boolean {
  return params.pinEnabled && params.biometricAvailable && params.biometricEnabled;
}

/** Maps native LocalAuthentication error codes to cancelled vs failed. */
export function classifyBiometricError(error?: string): 'cancelled' | 'failed' {
  if (error && CANCELLED_ERRORS.has(error)) return 'cancelled';
  return 'failed';
}
