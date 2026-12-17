import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Info, Plus, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react';
import { post } from '../api';
import { useApp } from '../context';
import { useI18n } from '../i18n';
import {
  getAppleBilling,
  getPlayBilling,
  isIOSApp,
  isNativeApp,
  type PlayBillingProductInfo,
} from '../native';
import { Button } from '../ui';
import {
  MOBILE_WALLET_FEE_PERCENT,
  MOBILE_WALLET_PACKAGES,
  type MobileWalletPackage,
} from '../../shared/mobile-subscription';

function formatUsdCents(cents: number): string {
  return `US$${(cents / 100).toFixed(2)}`;
}

export function MobileWalletPackages({
  onCredited,
  id,
}: {
  onCredited?: () => void;
  id?: string;
}) {
  const { locale } = useI18n();
  const { user, setUser, refreshUser, toast } = useApp();
  const navigate = useNavigate();
  const iosApp = isIOSApp();
  const native = isNativeApp();
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [storeProducts, setStoreProducts] = useState<Record<string, PlayBillingProductInfo>>({});

  const isZhTW = locale === 'zh-TW';
  const isZhCN = locale === 'zh-CN';
  const isJa = locale === 'ja';
  const isKo = locale === 'ko';

  const copy = {
    heading: isZhTW
      ? '儲值觀看點數（解鎖付費劇集）'
      : isZhCN
        ? '充值观看点数（解锁付费剧集）'
        : isJa
          ? 'ウォレットチャージ（有料エピソード解放）'
          : isKo
            ? '지갑 충전 패키지 (유료 회차 잠금 해제)'
            : 'Add Funding · Wallet Packages',
    feeBannerTitle: isZhTW
      ? `手機儲值手續費說明：${MOBILE_WALLET_FEE_PERCENT}%`
      : isZhCN
        ? `手机充值手续费说明：${MOBILE_WALLET_FEE_PERCENT}%`
        : isJa
          ? `モバイル決済手数料のご案内（${MOBILE_WALLET_FEE_PERCENT}%）`
          : isKo
            ? `모바일 결제 수수료 안내 (${MOBILE_WALLET_FEE_PERCENT}%)`
            : `Phone Funding Commission Fee (${MOBILE_WALLET_FEE_PERCENT}%)`,
    feeBannerBody: isZhTW
      ? '透過手機 App 儲值僅提供 US$20、US$50、US$99 三種方案，並收取 10% 手機手續費（US$20.00 入帳 US$18.00；US$50.00 入帳 US$45.00；US$99.00 入帳 US$89.10）。'
      : isZhCN
        ? '通过手机 App 充值仅提供 US$20、US$50、US$99 三种方案，并收取 10% 手机手续费（US$20.00 到账 US$18.00；US$50.00 到账 US$45.00；US$99.00 到账 US$89.10）。'
        : isJa
          ? 'モバイルアプリでのチャージは US$20・US$50・US$99 の3プランのみ対応し、10% の手数料がかかります（US$20 → US$18.00、US$50 → US$45.00、US$99 → US$89.10）。'
          : isKo
            ? '모바일 앱 충전은 US$20, US$50, US$99 패키지만 제공되며 10% 수수료가 부과됩니다 (US$20 → US$18.00, US$50 → US$45.00, US$99 → US$89.10).'
            : 'Mobile funding offers US$20, US$50, and US$99 packages with a 10% commission fee (pay US$20.00 → receive US$18.00; pay US$50.00 → receive US$45.00; pay US$99.00 → receive US$89.10).',
    receiveLabel: isZhTW ? '實際入帳錢包' : isZhCN ? '实际到账钱包' : isJa ? 'ウォレット受取額' : isKo ? '지갑 지급액' : 'Credits to wallet',
    feeLine: (fee: string) =>
      isZhTW ? `含 10% 手機手續費 (-${fee})` : isZhCN ? `含 10% 手机手续费 (-${fee})` : isJa ? `10% モバイル手数料 (-${fee})` : isKo ? `10% 모바일 수수료 (-${fee})` : `10% phone fee (-${fee})`,
    buyBtn: isZhTW ? '立即儲值' : isZhCN ? '立即充值' : isJa ? 'チャージする' : isKo ? '충전하기' : 'Add Funding',
    popularBadge: isZhTW ? '最受歡迎' : isZhCN ? '最受欢迎' : isJa ? '人気' : isKo ? '인기' : 'Popular',
    bestValueBadge: isZhTW ? '超值首選' : isZhCN ? '超值首选' : isJa ? 'お得' : isKo ? '추천' : 'Best Value',
    restoreBtn: iosApp
      ? (isZhTW ? '恢復未入帳的 App Store 儲值' : isZhCN ? '恢复未到账的 App Store 充值' : isJa ? '未反映の App Store 購入を復元' : isKo ? '미지급 App Store 충전 복원' : 'Restore Pending App Store Funding')
      : (isZhTW ? '恢復未入帳的 Google Play 儲值' : isZhCN ? '恢复未到账的 Google Play 充值' : isJa ? '未反映のチャージを復元' : isKo ? '미지급 Google Play 충전 복원' : 'Restore Pending Google Play Funding'),
    creditedMsg: (net: string) =>
      isZhTW
        ? `儲值成功！已入帳 ${net} 至您的錢包，可立即解鎖付費劇集。`
        : isZhCN
          ? `充值成功！已到账 ${net} 至您的钱包，可立即解锁付费剧集。`
          : `Funding added! ${net} has been credited to your wallet.`,
    storeUnavailable: iosApp
      ? (isZhTW
        ? 'App Store 儲值方案尚未就緒，請確認已透過 TestFlight 或 App Store 安裝最新版 iOS App。'
        : isZhCN
          ? 'App Store 充值方案尚未就绪，请确认已通过 TestFlight 或 App Store 安装最新版 iOS App。'
          : 'App Store funding packages are not active yet. Please ensure you installed the latest iOS build.')
      : (isZhTW
        ? 'Google Play 儲值商品尚未啟用，請確認已透過 Google Play 安裝最新版 App。'
        : isZhCN
          ? 'Google Play 充值商品尚未启用，请确认已通过 Google Play 安装最新版 App。'
          : 'Google Play wallet packages are being activated. Please install the latest build via Google Play.'),
    noPendingMsg: iosApp
      ? (isZhTW ? '目前沒有待處理的 App Store 儲值紀錄。' : isZhCN ? '目前没有待处理的 App Store 充值记录。' : 'No pending App Store funding purchases found.')
      : (isZhTW ? '目前沒有待處理的 Google Play 儲值紀錄。' : isZhCN ? '目前没有待处理的 Google Play 充值记录。' : 'No pending Google Play funding purchases found.'),
  };

  useEffect(() => {
    if (!native) return;
    const productIds = MOBILE_WALLET_PACKAGES.map(p => p.productId);
    const loader = iosApp ? getAppleBilling()?.queryInAppProducts : getPlayBilling()?.queryInAppProducts;
    if (!loader) return;
    loader({ productIds })
      .then(res => {
        const map: Record<string, PlayBillingProductInfo> = {};
        for (const item of res.products || []) {
          if (item.productId) map[item.productId] = item;
        }
        setStoreProducts(map);
      })
      .catch(() => {});
  }, [native, iosApp]);

  const verifyAndFinishApple = async (purchase: {
    productId: string;
    transactionId: string;
    originalTransactionId?: string;
    signedTransactionInfo?: string;
    environment?: 'Production' | 'Sandbox' | 'Xcode';
  }) => {
    const res = await post<{ ok: boolean; alreadyCredited?: boolean; credited_usd_cents?: number; user?: any }>(
      '/api/wallet/apple/verify',
      {
        productId: purchase.productId,
        transactionId: purchase.transactionId,
        originalTransactionId: purchase.originalTransactionId,
        signedTransactionInfo: purchase.signedTransactionInfo,
        environment: purchase.environment,
      },
    );
    const apple = getAppleBilling();
    if (apple?.finishTransaction) {
      await apple.finishTransaction({ transactionId: purchase.transactionId }).catch(() => {});
    }
    if (res.user) setUser(res.user);
    else await refreshUser();
    onCredited?.();
    return res;
  };

  const verifyAndConsumePlay = async (productId: string, purchaseToken: string, orderId?: string) => {
    const res = await post<{ ok: boolean; alreadyCredited?: boolean; credited_usd_cents?: number; user?: any }>(
      '/api/wallet/google-play/verify',
      { productId, purchaseToken, orderId },
    );
    const billing = getPlayBilling();
    if (billing?.consumePurchase) {
      await billing.consumePurchase({ purchaseToken }).catch(() => {});
    }
    if (res.user) setUser(res.user);
    else await refreshUser();
    onCredited?.();
    return res;
  };

  const buyPackage = async (pkg: MobileWalletPackage) => {
    if (!user) {
      navigate('/auth?next=/shop');
      return;
    }
    if (busyProductId) return;
    setBusyProductId(pkg.productId);
    try {
      if (iosApp) {
        const apple = getAppleBilling();
        if (!apple?.purchaseInAppProduct) {
          throw new Error(copy.storeUnavailable);
        }
        const purchase = await apple.purchaseInAppProduct({ productId: pkg.productId });
        const res = await verifyAndFinishApple({
          productId: purchase.productId || pkg.productId,
          transactionId: purchase.transactionId,
          originalTransactionId: purchase.originalTransactionId,
          signedTransactionInfo: purchase.signedTransactionInfo,
          environment: purchase.environment,
        });
        const credited = formatUsdCents(res.credited_usd_cents ?? pkg.netUsdCents);
        toast(copy.creditedMsg(credited));
        return;
      }
      const billing = getPlayBilling();
      if (!native || !billing?.purchaseInAppProduct) {
        throw new Error(copy.storeUnavailable);
      }
      const purchase = await billing.purchaseInAppProduct({ productId: pkg.productId, userId: user.id });
      const res = await verifyAndConsumePlay(purchase.productId || pkg.productId, purchase.purchaseToken, purchase.orderId);
      const credited = formatUsdCents(res.credited_usd_cents ?? pkg.netUsdCents);
      toast(copy.creditedMsg(credited));
    } catch (caught) {
      const msg = (caught as Error)?.message || copy.storeUnavailable;
      if (!/cancel/i.test(msg)) toast(msg, true);
    } finally {
      setBusyProductId(null);
    }
  };

  const restorePending = async () => {
    if (!user) {
      navigate('/auth?next=/shop');
      return;
    }
    setRestoring(true);
    try {
      if (iosApp) {
        const apple = getAppleBilling();
        if (!apple?.queryUnfinishedConsumables) {
          toast(copy.storeUnavailable, true);
          return;
        }
        const res = await apple.queryUnfinishedConsumables({ productIds: MOBILE_WALLET_PACKAGES.map(p => p.productId) });
        const pending = (res.purchases || []).filter(p =>
          MOBILE_WALLET_PACKAGES.some(pkg => pkg.productId === p.productId) && p.transactionId,
        );
        if (!pending.length) {
          toast(copy.noPendingMsg);
          return;
        }
        let totalCreditedCents = 0;
        for (const item of pending) {
          const verified = await verifyAndFinishApple(item);
          totalCreditedCents += verified.credited_usd_cents ?? 0;
        }
        toast(copy.creditedMsg(formatUsdCents(totalCreditedCents)));
        return;
      }
      const billing = getPlayBilling();
      if (!billing?.queryUnconsumedInAppPurchases) {
        toast(copy.storeUnavailable, true);
        return;
      }
      const res = await billing.queryUnconsumedInAppPurchases();
      const pending = (res.purchases || []).filter(p =>
        MOBILE_WALLET_PACKAGES.some(pkg => pkg.productId === p.productId) && p.purchaseToken,
      );
      if (!pending.length) {
        toast(copy.noPendingMsg);
        return;
      }
      let totalCreditedCents = 0;
      for (const item of pending) {
        const verified = await verifyAndConsumePlay(item.productId, item.purchaseToken, item.orderId);
        totalCreditedCents += verified.credited_usd_cents ?? 0;
      }
      toast(copy.creditedMsg(formatUsdCents(totalCreditedCents)));
    } catch (caught) {
      toast((caught as Error).message, true);
    } finally {
      setRestoring(false);
    }
  };

  return (
    <section className="panel shop-funding-panel" id={id}>
      <div className="shop-section-head">
        <div className="shop-section-title">
          <img className="nav-custom-icon nav-custom-icon-md" src="/images/nav-wallet.png" alt="" width={28} height={28} />
          <h2>{copy.heading}</h2>
        </div>
      </div>

      <div className="shop-fee-notice" role="note">
        <Info size={16} aria-hidden="true" />
        <div>
          <strong>{copy.feeBannerTitle}</strong>
          <p>{copy.feeBannerBody}</p>
        </div>
      </div>

      <div className="shop-package-grid">
        {MOBILE_WALLET_PACKAGES.map((pkg, idx) => {
          const storeInfo = storeProducts[pkg.productId];
          const grossLabel = formatUsdCents(pkg.grossUsdCents);
          const feeLabel = formatUsdCents(pkg.feeUsdCents);
          const netLabel = formatUsdCents(pkg.netUsdCents);
          const storePrice = storeInfo?.formattedPrice;
          const badge = idx === 1 ? copy.popularBadge : idx === 2 ? copy.bestValueBadge : null;
          return (
            <div key={pkg.productId} className={`shop-package-card ${idx === 1 ? 'is-featured' : ''}`}>
              <div className="shop-package-top">
                <div>
                  <span className="shop-package-gross">{grossLabel}</span>
                  {storePrice && storePrice !== grossLabel && (
                    <small className="shop-package-store-price">{storePrice}</small>
                  )}
                </div>
                {badge && (
                  <span className="shop-package-badge">
                    <Sparkles size={11} aria-hidden="true" />
                    {badge}
                  </span>
                )}
              </div>

              <div className="shop-package-receive">
                <small>{copy.receiveLabel}</small>
                <strong>{netLabel}</strong>
                <span>{copy.feeLine(feeLabel)}</span>
              </div>

              <Button
                type="button"
                className={`button ${idx === 1 ? 'primary' : 'secondary'} wide`}
                busy={busyProductId === pkg.productId}
                disabled={!!busyProductId && busyProductId !== pkg.productId}
                onClick={() => buyPackage(pkg)}
              >
                <Plus size={15} />
                {copy.buyBtn} · {storePrice || grossLabel}
              </Button>
            </div>
          );
        })}
      </div>

      {native && (
        <div className="shop-restore-row">
          <Button type="button" className="button ghost small" busy={restoring} onClick={restorePending}>
            <RotateCcw size={14} />
            {copy.restoreBtn}
          </Button>
        </div>
      )}

      <p className="field-hint shop-funding-foot">
        <ShieldCheck size={14} aria-hidden="true" />
        <span>
          {isZhTW
            ? '儲值餘額永不過期，可用於解鎖 LingYingDrama 所有付費短劇單集或全劇。'
            : isZhCN
              ? '充值余额永不过期，可用于解锁 LingYingDrama 所有付费短剧单集或全剧。'
              : 'Funded wallet balance never expires and can be used to unlock any paid episode or full series on LingYingDrama.'}
        </span>
      </p>
    </section>
  );
}

export const GooglePlayWalletPackages = MobileWalletPackages;
