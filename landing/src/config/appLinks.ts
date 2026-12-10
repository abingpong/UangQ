export const APP_WEB_URL = 'https://uangq-bqz8b.firebaseapp.com/';

const envApkUrl = (import.meta.env.VITE_APK_DOWNLOAD_URL as string | undefined)?.trim();
const envApkVersion = (import.meta.env.VITE_APK_VERSION as string | undefined)?.trim();

/**
 * Permanent direct APK link:
 * Set VITE_APK_DOWNLOAD_URL in .env for external CDN / GitHub Releases,
 * or drop the compiled APK at landing/public/downloads/uangq.apk.
 */
export const APK_DOWNLOAD_URL = envApkUrl && envApkUrl.length > 0 ? envApkUrl : '/downloads/uangq.apk';
export const APK_FILE_NAME = 'UangQ-Android.apk';
export const APK_VERSION_LABEL = envApkVersion && envApkVersion.length > 0 ? envApkVersion : 'v1.1.1';
