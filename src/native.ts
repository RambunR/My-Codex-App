const NATIVE_TOKEN_KEY = 'lingying-native-session';

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    Browser?: { open?: (opts: { url: string }) => Promise<void> };
  };
}

export function getNativePlatform(): 'ios' | 'android' | 'web' {
  if (typeof window === 'undefined') return 'web';
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  const platform = cap?.getPlatform?.();
  if (platform === 'ios' || platform === 'android') return platform;
  if (window.location.protocol === 'capacitor:') return 'ios';
  return 'web';
}

export function isIOSApp(): boolean {
  return getNativePlatform() === 'ios';
}

export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  return window.location.protocol === 'capacitor:';
}

export function getNativeToken(): string | null {
  if (!isNativeApp()) return null;
  try {
    const token = localStorage.getItem(NATIVE_TOKEN_KEY);
    return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
  } catch {
    return null;
  }
}

export function setNativeToken(token: string | null | undefined): void {
  if (!isNativeApp()) return;
  try {
    if (token && /^[a-f0-9]{64}$/.test(token)) localStorage.setItem(NATIVE_TOKEN_KEY, token);
    else localStorage.removeItem(NATIVE_TOKEN_KEY);
  } catch {
    // Ignore storage denial
  }
}

export function clearNativeToken(): void {
  setNativeToken(null);
}

export async function openExternalUrl(url: string): Promise<void> {
  if (typeof window === 'undefined') return;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  if (isNativeApp() && cap?.Plugins?.Browser?.open) {
    try {
      await cap.Plugins.Browser.open({ url });
      return;
    } catch {
      // Fallback below
    }
  }
  window.location.assign(url);
}
