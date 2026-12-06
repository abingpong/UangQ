// Detects a newer deployed web bundle by comparing the script URL in index.html. No imports.

export function extractBundleSrc(html: string): string | null {
  const match = /<script[^>]+src="([^"]*\/_expo\/static\/js\/web\/[^"]+\.js)"/.exec(html);
  return match ? match[1] : null;
}

export function isNewVersionAvailable(currentSrc: string | null, remoteHtml: string): boolean {
  const remote = extractBundleSrc(remoteHtml);
  return Boolean(currentSrc && remote && remote !== currentSrc);
}
