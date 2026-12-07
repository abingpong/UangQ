import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import {
  classifyBiometricError,
  resolveBiometricKind,
  type BiometricAuthResult,
  type BiometricAvailability,
} from './biometricsRules';

export {
  canUseBiometricUnlock,
  classifyBiometricError,
  resolveBiometricKind,
  type BiometricAuthResult,
  type BiometricAvailability,
  type BiometricKind,
} from './biometricsRules';

export async function getBiometricAvailability(): Promise<BiometricAvailability> {
  if (Platform.OS === 'web') return { available: false, kind: 'biometric' };
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) return { available: false, kind: 'biometric' };
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    if (!enrolled) return { available: false, kind: 'biometric' };
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    return {
      available: true,
      kind: resolveBiometricKind(types, LocalAuthentication.AuthenticationType),
    };
  } catch {
    return { available: false, kind: 'biometric' };
  }
}

export async function authenticateBiometric(options: {
  promptMessage: string;
  cancelLabel: string;
  fallbackLabel: string;
}): Promise<BiometricAuthResult> {
  if (Platform.OS === 'web') return 'failed';
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: options.promptMessage,
      cancelLabel: options.cancelLabel,
      fallbackLabel: options.fallbackLabel,
      disableDeviceFallback: true,
    });
    if (result.success) return 'ok';
    return classifyBiometricError(result.error);
  } catch {
    return 'failed';
  }
}
