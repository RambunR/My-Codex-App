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
 * Native app session tokens live strictly in sessionStorage so every cold app launch
 * requires signing in or registering again, while keeping the session active during
 * the current app run (including OAuth Custom Tab & Play Billing handoffs).
 */
export function getNativeToken(): string | null {
  if (!isNativeApp()) return null;
  try {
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
    localStorage.removeItem(NATIVE_TOKEN_KEY);
    if (token && /^[a-f0-9]{64}$/.test(token)) sessionStorage.setItem(NATIVE_TOKEN_KEY, token);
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
