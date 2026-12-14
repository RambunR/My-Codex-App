import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Coins, Info, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react';
import { post } from '../api';
import { useApp } from '../context';
import { useI18n } from '../i18n';
import { getPlayBilling, isNativeApp, type PlayBillingProductInfo } from '../native';
import { Button } from '../ui';
import {
  MOBILE_WALLET_FEE_PERCENT,
  MOBILE_WALLET_PACKAGES,
  type MobileWalletPackage,
} from '../../shared/mobile-subscription';

function formatUsdCents(cents: number): string {
  return `US$${(cents / 100).toFixed(2)}`;
}

export function GooglePlayWalletPackages({ onCredited }: { onCredited?: () => void }) {
  const { locale } = useI18n();
  const { user, setUser, refreshUser, toast } = useApp();
  const navigate = useNavigate();
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [playProducts, setPlayProducts] = useState<Record<string, PlayBillingProductInfo>>({});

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
            : 'Wallet Funding Packages (Unlock Paid Dramas)',
    feeBannerTitle: isZhTW
      ? `App 付款手續費說明：${MOBILE_WALLET_FEE_PERCENT}%`
      : isZhCN
        ? `App 付款手续费说明：${MOBILE_WALLET_FEE_PERCENT}%`
        : isJa
          ? `アプリ決済手数料のご案内（${MOBILE_WALLET_FEE_PERCENT}%）`
          : isKo
            ? `앱 결제 수수료 안내 (${MOBILE_WALLET_FEE_PERCENT}%)`
            : `App Payment Fee Notice (${MOBILE_WALLET_FEE_PERCENT}%)`,
    feeBannerBody: isZhTW
      ? '透過手機 App 儲值錢包，LingYingDrama 將收取 10% App 付款手續費（例如：支付 US$25.00 實際入帳 US$22.50；US$50.00 入帳 US$45.00；US$100.00 入帳 US$90.00）。'
      : isZhCN
        ? '通过手机 App 充值钱包，LingYingDrama 将收取 10% App 付款手续费（例如：支付 US$25.00 实际到账 US$22.50；US$50.00 到账 US$45.00；US$100.00 到账 US$90.00）。'
        : isJa
          ? 'アプリ内チャージには LingYingDrama のアプリ決済手数料 10% がかかります（例：US$25.00 のお支払いで US$22.50 チャージ、US$50.00 → US$45.00、US$100.00 → US$90.00）。'
          : isKo
            ? '앱 내 지갑 충전 시 LingYingDrama 앱 결제 수수료 10%가 부과됩니다 (예: US$25.00 결제 시 US$22.50 지급, US$50.00 → US$45.00, US$100.00 → US$90.00).'
            : 'For in-app wallet top-ups, a 10% app payment fee is charged by LingYingDrama (e.g., pay US$25.00 → receive US$22.50; pay US$50.00 → receive US$45.00; pay US$100.00 → receive US$90.00).',
    receiveLabel: isZhTW ? '實際入帳' : isZhCN ? '实际到账' : isJa ? '受取残高' : isKo ? '지급 금액' : 'You receive',
    feeLine: (fee: string) =>
      isZhTW ? `含 10% App 手續費 (-${fee})` : isZhCN ? `含 10% App 手续费 (-${fee})` : isJa ? `10% アプリ手数料 (-${fee})` : isKo ? `10% 앱 수수료 (-${fee})` : `10% app fee (-${fee})`,
    buyBtn: isZhTW ? '儲值' : isZhCN ? '充值' : isJa ? 'チャージ' : isKo ? '충전하기' : 'Top Up',
    popularBadge: isZhTW ? '最受歡迎' : isZhCN ? '最受欢迎' : isJa ? '人気' : isKo ? '인기' : 'Popular',
    bestValueBadge: isZhTW ? '超值首選' : isZhCN ? '超值首选' : isJa ? 'お得' : isKo ? '추천' : 'Best Value',
    restoreBtn: isZhTW ? '恢復未入帳的 Google Play 儲值' : isZhCN ? '恢复未到账的 Google Play 充值' : isJa ? '未反映のチャージを復元' : isKo ? '미지급 Google Play 충전 복원' : 'Restore Pending Google Play Top-Up',
    creditedMsg: (net: string) =>
      isZhTW
        ? `儲值成功！已入帳 ${net} 至您的錢包。`
        : isZhCN
          ? `充值成功！已到账 ${net} 至您的钱包。`
          : `Top-up successful! ${net} has been added to your wallet.`,
    playUnavailable: isZhTW
      ? 'Google Play 儲值商品尚未啟用，請確認已透過 Google Play 安裝最新版 App。'
      : isZhCN
        ? 'Google Play 充值商品尚未启用，请确认已通过 Google Play 安装最新版 App。'
        : 'Google Play wallet packages are being activated. Please install the latest build via Google Play.',
    noPendingMsg: isZhTW
      ? '目前沒有待處理的 Google Play 儲值紀錄。'
      : isZhCN
        ? '目前没有待处理的 Google Play 充值记录。'
        : 'No pending Google Play top-up purchases found.',
  };

  useEffect(() => {
    if (!isNativeApp()) return;
    const billing = getPlayBilling();
    if (!billing?.queryInAppProducts) return;
    billing
      .queryInAppProducts({ productIds: MOBILE_WALLET_PACKAGES.map(p => p.productId) })
      .then(res => {
        const map: Record<string, PlayBillingProductInfo> = {};
        for (const item of res.products || []) {
          if (item.productId) map[item.productId] = item;
        }
        setPlayProducts(map);
      })
      .catch(() => {});
  }, []);

  const verifyAndConsume = async (productId: string, purchaseToken: string, orderId?: string) => {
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
      const billing = getPlayBilling();
      if (!isNativeApp() || !billing?.purchaseInAppProduct) {
        throw new Error(copy.playUnavailable);
      }
      const purchase = await billing.purchaseInAppProduct({ productId: pkg.productId, userId: user.id });
      const res = await verifyAndConsume(purchase.productId || pkg.productId, purchase.purchaseToken, purchase.orderId);
      const credited = formatUsdCents(res.credited_usd_cents ?? pkg.netUsdCents);
      toast(copy.creditedMsg(credited));
    } catch (caught) {
      const msg = (caught as Error)?.message || copy.playUnavailable;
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
    const billing = getPlayBilling();
    if (!billing?.queryUnconsumedInAppPurchases) {
      toast(copy.playUnavailable, true);
      return;
    }
    setRestoring(true);
    try {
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
        const verified = await verifyAndConsume(item.productId, item.purchaseToken, item.orderId);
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
    <section className="panel shop-funding-panel">
      <div className="shop-section-head">
        <div className="shop-section-title">
          <Coins size={20} aria-hidden="true" />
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
          const playInfo = playProducts[pkg.productId];
          const grossLabel = formatUsdCents(pkg.grossUsdCents);
          const feeLabel = formatUsdCents(pkg.feeUsdCents);
          const netLabel = formatUsdCents(pkg.netUsdCents);
          const storePrice = playInfo?.formattedPrice;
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
                {copy.buyBtn} · {storePrice || grossLabel}
              </Button>
            </div>
          );
        })}
      </div>

      {isNativeApp() && (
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
            ? '儲值點數永不過期，可用於解鎖 LingYingDrama 所有付費短劇單集或全劇。'
            : isZhCN
              ? '充值点数永不过期，可用于解锁 LingYingDrama 所有付费短剧单集或全剧。'
              : 'Wallet credit never expires and can be used to unlock any paid drama episode or full series.'}
        </span>
      </p>
    </section>
  );
}
