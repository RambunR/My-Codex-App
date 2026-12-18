const NATIVE_TOKEN_KEY = 'lingying-native-session';

export interface PlayBillingPurchase {
  purchaseToken: string;
  productId: string;
  orderId?: string;
  purchaseTime?: number;
  expiryTimeMillis?: number;
  autoRenewing?: boolean;
}

export interface PlayBillingProductInfo {
  productId: string;
  title?: string;
  name?: string;
  formattedPrice?: string;
  priceCurrencyCode?: string;
  priceAmountMicros?: number;
}

export interface PlayBillingBridge {
  purchaseSubscription?: (opts: { productId: string; userId?: string }) => Promise<PlayBillingPurchase>;
  queryActiveSubscriptions?: () => Promise<{ purchases: PlayBillingPurchase[] }>;
  queryInAppProducts?: (opts: { productIds: string[] }) => Promise<{ products: PlayBillingProductInfo[] }>;
  purchaseInAppProduct?: (opts: { productId: string; userId?: string }) => Promise<PlayBillingPurchase>;
  consumePurchase?: (opts: { purchaseToken: string }) => Promise<{ ok: boolean; purchaseToken?: string }>;
  queryUnconsumedInAppPurchases?: () => Promise<{ purchases: PlayBillingPurchase[] }>;
}

export interface AppleBillingPurchase {
  productId: string;
  transactionId: string;
  originalTransactionId: string;
  signedTransactionInfo?: string;
  purchaseTimeMillis?: number;
  expiryTimeMillis?: number;
  autoRenewing?: boolean;
  environment?: 'Production' | 'Sandbox' | 'Xcode';
}

export interface AppleBillingBridge {
  purchaseSubscription?: (opts: { productId: string }) => Promise<AppleBillingPurchase>;
  restorePurchases?: () => Promise<{ purchases: AppleBillingPurchase[] }>;
  queryActiveSubscriptions?: () => Promise<{ purchases: AppleBillingPurchase[] }>;
  manageSubscriptions?: () => Promise<{ ok: boolean; fallbackUrl?: boolean; purchases?: AppleBillingPurchase[] }>;
  queryInAppProducts?: (opts: { productIds: string[] }) => Promise<{ products: PlayBillingProductInfo[] }>;
  purchaseInAppProduct?: (opts: { productId: string }) => Promise<AppleBillingPurchase>;
  finishTransaction?: (opts: { transactionId: string }) => Promise<{ ok: boolean; transactionId?: string }>;
  queryUnfinishedConsumables?: (opts?: { productIds?: string[] }) => Promise<{ purchases: AppleBillingPurchase[] }>;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    Browser?: {
      open?: (opts: { url: string; presentationStyle?: string }) => Promise<void>;
      close?: () => Promise<void>;
    };
    App?: {
      addListener?: (eventName: string, listener: (data: any) => void) => Promise<{ remove?: () => void }> | { remove?: () => void };
      exitApp?: () => void;
    };
    PlayBilling?: PlayBillingBridge;
    AppleBilling?: AppleBillingBridge;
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

export function getPlayBilling(): PlayBillingBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor?.Plugins?.PlayBilling;
}

export function getAppleBilling(): AppleBillingBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor?.Plugins?.AppleBilling;
}

/**
 * On iOS, persist the native session token in localStorage so iOS devices and Simulator
 * remember login across cold launches and rebuilds until explicit sign-out or expiry.
 * On Android, keep session tokens in sessionStorage per Android v1.2.4 app-open auth.
 */
export function getNativeToken(): string | null {
  if (!isNativeApp()) return null;
  try {
    if (isIOSApp()) {
      const persisted = localStorage.getItem(NATIVE_TOKEN_KEY);
      if (persisted && /^[a-f0-9]{64}$/.test(persisted)) return persisted;
      const session = sessionStorage.getItem(NATIVE_TOKEN_KEY);
      if (session && /^[a-f0-9]{64}$/.test(session)) {
        localStorage.setItem(NATIVE_TOKEN_KEY, session);
        return session;
      }
      return null;
    }
    localStorage.removeItem(NATIVE_TOKEN_KEY);
    const token = sessionStorage.getItem(NATIVE_TOKEN_KEY);
    return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
  } catch {
    return null;
  }
}

export function setNativeToken(token: string | null | undefined): void {
  if (!isNativeApp()) return;
  try {
    const valid = !!(token && /^[a-f0-9]{64}$/.test(token));
    if (isIOSApp()) {
      if (valid) {
        localStorage.setItem(NATIVE_TOKEN_KEY, token!);
        sessionStorage.setItem(NATIVE_TOKEN_KEY, token!);
      } else {
        localStorage.removeItem(NATIVE_TOKEN_KEY);
        sessionStorage.removeItem(NATIVE_TOKEN_KEY);
      }
      return;
    }
    localStorage.removeItem(NATIVE_TOKEN_KEY);
    if (valid) sessionStorage.setItem(NATIVE_TOKEN_KEY, token!);
    else sessionStorage.removeItem(NATIVE_TOKEN_KEY);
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

export async function closeExternalBrowser(): Promise<void> {
  if (typeof window === 'undefined') return;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  try {
    await cap?.Plugins?.Browser?.close?.();
  } catch {
    // Ignore if already closed
  }
}
