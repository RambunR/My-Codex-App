import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Crown, Play, RotateCcw, Settings, ShieldCheck, Sparkles } from 'lucide-react';
import { post, useApi } from '../api';
import { useApp } from '../context';
import { useI18n } from '../i18n';
import { getAppleBilling, getPlayBilling, isIOSApp, isNativeApp } from '../native';
import { Button, Empty, ErrorState, Loading, PageTitle, SeriesCard } from '../ui';
import type { Series } from '../../shared/config';
import { MOBILE_SUBSCRIPTION_PRODUCT_ID, type MobileSubscriptionState } from '../../shared/mobile-subscription';

interface MobileSubResponse {
  plan: {
    product_id: string;
    price_hkd_cents: number;
    currency: string;
    interval: string;
    min_series: number;
  };
  subscription: MobileSubscriptionState;
  included_count: number;
  series: Series[];
}

export function MobilePass() {
  const { locale } = useI18n();
  const { user, setUser, refreshUser, toast } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data, loading, error, refresh } = useApi<MobileSubResponse>('/api/mobile-subscription');
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [managing, setManaging] = useState(false);
  const [storePrice, setStorePrice] = useState<string>('');
  const reconciled = useRef('');

  const iosApp = isIOSApp();

  useEffect(() => {
    if (!iosApp) return;
    const apple = getAppleBilling();
    if (!apple?.queryInAppProducts) return;
    apple.queryInAppProducts({ productIds: [MOBILE_SUBSCRIPTION_PRODUCT_ID] })
      .then(res => {
        const match = (res.products || []).find(p => p.productId === MOBILE_SUBSCRIPTION_PRODUCT_ID);
        if (match?.formattedPrice) setStorePrice(match.formattedPrice);
      })
      .catch(() => {});
  }, [iosApp]);
  const isZhTW = locale === 'zh-TW';
  const isZhCN = locale === 'zh-CN';
  const isJa = locale === 'ja';
  const isKo = locale === 'ko';

  const unitPrice = storePrice || 'HK$88';
  const periodUnit = isZhTW || isZhCN || isJa ? '月' : isKo ? '월' : 'month';
  const formattedPeriodPrice = `${unitPrice} / ${periodUnit}`;

  const copy = {
    eyebrow: isZhTW ? '手機專屬會員方案' : isZhCN ? '手机专属会员方案' : isJa ? 'モバイル限定パス' : isKo ? '모바일 전용 패스' : 'MOBILE SUBSCRIPTION PLAN',
    title: isZhTW ? '靈映手機月費通行證' : isZhCN ? '灵映手机月费通行证' : isJa ? 'LingYing モバイルパス' : isKo ? 'LingYing 모바일 패스' : 'LingYing Mobile Pass',
    subtitle: isZhTW
      ? `每月 ${unitPrice}，無限暢看管理員精選 20+ 部熱門豎屏短劇，隨時可取消。`
      : isZhCN
        ? `每月 ${unitPrice}，无限畅看管理员精选 20+ 部热门竖屏短剧，随时可取消。`
        : isJa
          ? `月額 ${unitPrice} で厳選 20 作品以上の縦型ドラマが見放題。いつでも解約可能。`
          : isKo
            ? `월 ${unitPrice}로 엄선된 20편 이상의 인기 세로형 드라마를 자유롭게 감상하세요.`
            : `${formattedPeriodPrice} for unlimited access to 20+ selected short drama series. Cancel anytime.`,
    priceLabel: formattedPeriodPrice,
    activeBadge: isZhTW ? '會員生效中' : isZhCN ? '会员生效中' : isJa ? '加入中' : isKo ? '구독 중' : 'Active Pass',
    subscribeBtn: isZhTW ? `立即訂閱 · ${formattedPeriodPrice}` : isZhCN ? `立即订阅 · ${formattedPeriodPrice}` : isJa ? `登録する · ${formattedPeriodPrice}` : isKo ? `구독하기 · ${formattedPeriodPrice}` : `Subscribe · ${formattedPeriodPrice}`,
    signInBtn: isZhTW ? `登入後訂閱 · ${formattedPeriodPrice}` : isZhCN ? `登录后订阅 · ${formattedPeriodPrice}` : isJa ? 'サインインして登録' : isKo ? '로그인 후 구독하기' : `Sign in to Subscribe · ${formattedPeriodPrice}`,
    manageSubBtn: isZhTW ? '管理 / 取消 Apple 訂閱' : isZhCN ? '管理 / 取消 Apple 订阅' : isJa ? 'サブスクリプションを管理・解約' : isKo ? 'Apple 구독 관리 / 해지' : 'Manage / Cancel Subscription',
    autoRenewOff: (date: string) =>
      isZhTW ? `已取消自動續訂 · 有效期至 ${date}`
        : isZhCN ? `已取消自动续订 · 有效期至 ${date}`
          : isJa ? `自動更新オフ · ${date} まで利用可能`
            : isKo ? `자동 갱신 해제됨 · ${date}까지 이용 가능`
              : `Auto-renew off · Access ends ${date}`,
    restoreBtn: iosApp
      ? (isZhTW ? '恢復 App Store 購買' : isZhCN ? '恢复 App Store 购买' : isJa ? '購入を復元' : isKo ? '구매 복원' : 'Restore App Store Purchase')
      : (isZhTW ? '恢復 Google Play 訂閱' : isZhCN ? '恢复 Google Play 订阅' : isJa ? '購入を復元' : isKo ? '구매 복원' : 'Restore Google Play Purchase'),
    includedHeading: isZhTW ? '本月手機會員專屬免費短劇（20部精選）' : isZhCN ? '本月手机会员专属免费短剧（20部精选）' : isJa ? '今月のモバイル会員限定・無料ドラマ' : isKo ? '이달의 모바일 구독 전용 무료 드라마' : "This Month's Mobile-Exclusive Free Dramas",
    includedCount: (n: number) =>
      isZhTW ? `目前已精選 ${n} 部劇集（僅限手機訂閱會員免費觀看）`
        : isZhCN ? `目前已精选 ${n} 部剧集（仅限手机订阅会员免费观看）`
          : isJa ? `${n} 作品がモバイル会員限定で見放題`
            : isKo ? `현재 ${n}개 시리즈 포함 (모바일 구독 회원 전용 무료)`
              : `${n} curated series included free exclusively for Mobile Pass subscribers`,
    perks: isZhTW
      ? ['精選 20+ 部完整劇集全集免費觀看', '手機 App 與帳號雲端即時同步', iosApp ? '透過 Apple App 內購買自動續訂，隨時可於 Apple 帳號設定取消' : '非訂閱用戶仍維持單集付費，隨時可取消續訂']
      : isZhCN
        ? ['精选 20+ 部完整剧集全集免费观看', '手机 App 与账号云端实时同步', iosApp ? '通过 Apple App 内购买自动续订，随时可在 Apple 账户设置取消' : '非订阅用户仍维持单集付费，随时可取消续订']
        : isJa
          ? ['厳選 20 作品以上の全話を追加料金なしで視聴', 'モバイルアプリとアカウント間で会員ステータスを即時同期', '自動更新はいつでもキャンセル可能']
          : isKo
            ? ['엄선된 20편 이상 시리즈 전 회차 무료 감상', '앱과 계정이 실시간 동기화되어 즉시 시청', '언제든지 간편하게 해지 가능']
            : ['Watch every episode of 20+ curated series freely', 'Synced live across your LingYing account', 'Recurring HK$88/month — cancel anytime'],
    renewsOn: (date: string) =>
      isZhTW ? `有效期至 ${date}` : isZhCN ? `有效期至 ${date}` : isJa ? `有効期限: ${date}` : isKo ? `만료일: ${date}` : `Valid through ${date}`,
    activatedMsg: isZhTW ? '手機月費通行證已開通！立即暢看所有精選劇集。' : isZhCN ? '手机月费通行证已开通！立即畅看所有精选剧集。' : 'Mobile Pass activated! Enjoy unlimited access to all selected series.',
    playUnavailable: iosApp
      ? (isZhTW
        ? 'App Store 訂閱商品尚未就緒，請稍後再試或確認已安裝最新 iOS 版本。'
        : isZhCN
          ? 'App Store 订阅商品尚未就绪，请稍后再试或确认已安装最新 iOS 版本。'
          : 'App Store subscription product is currently unavailable. Please ensure you have the latest iOS build installed.')
      : (isZhTW
        ? 'Google Play 訂閱商品正在啟用中，請確認已透過 Google Play 商店安裝最新版 App。'
        : isZhCN
          ? 'Google Play 订阅商品正在启用中，请确认已通过 Google Play 商店安装最新版 App。'
          : 'Google Play subscription product is being activated. Please ensure you installed the latest build from Google Play.'),
    noActivePurchase: iosApp
      ? (isZhTW ? '找不到有效的 App Store 訂閱紀錄。' : isZhCN ? '未找到有效的 App Store 订阅记录。' : 'No active App Store subscription found on this Apple Account.')
      : (isZhTW ? '找不到有效的 Google Play 訂閱紀錄。' : isZhCN ? '未找到有效的 Google Play 订阅记录。' : 'No active Google Play subscription found on this account.'),
  };

  useEffect(() => {
    const status = params.get('checkout');
    const sessionId = params.get('session_id');
    const clear = () => {
      const next = new URLSearchParams(params);
      next.delete('checkout');
      next.delete('session_id');
      setParams(next, { replace: true });
    };
    if (status === 'cancelled') {
      clear();
      return;
    }
    if (status === 'success' && sessionId && reconciled.current !== sessionId) {
      reconciled.current = sessionId;
      setBusy(true);
      post<{ active: boolean; user?: any }>('/api/mobile-subscription/reconcile', { session_id: sessionId })
        .then(async res => {
          if (res.user) setUser(res.user);
          else await refreshUser();
          refresh();
          if (res.active) toast(copy.activatedMsg);
        })
        .catch(err => toast((err as Error).message, true))
        .finally(() => {
          setBusy(false);
          clear();
        });
    }
  }, [params.get('checkout'), params.get('session_id')]);

  const subscription = user?.mobile_subscription || data?.subscription;
  const active = !!subscription?.active;

  const subscribe = async () => {
    if (!user) {
      navigate('/auth?next=/mobile-pass');
      return;
    }
    if (busy || active) return;
    setBusy(true);
    try {
      if (!isNativeApp()) {
        throw new Error(
          isZhTW
            ? '手機月費通行證僅限於 LingYingDrama 手機 App 內訂閱與使用。'
            : isZhCN
              ? '手机月费通行证仅限于 LingYingDrama 手机 App 内订阅与使用。'
              : 'LingYing Mobile Pass is exclusive to the LingYingDrama mobile app. Please open the app to subscribe.',
        );
      }
      if (iosApp) {
        const apple = getAppleBilling();
        if (!apple?.purchaseSubscription) {
          throw new Error(copy.playUnavailable);
        }
        const purchase = await apple.purchaseSubscription({ productId: MOBILE_SUBSCRIPTION_PRODUCT_ID });
        const verified = await post<{ ok: boolean; user?: any }>('/api/mobile-subscription/apple/verify', {
          productId: purchase.productId || MOBILE_SUBSCRIPTION_PRODUCT_ID,
          transactionId: purchase.transactionId,
          originalTransactionId: purchase.originalTransactionId,
          signedTransactionInfo: purchase.signedTransactionInfo,
          expiryTimeMillis: purchase.expiryTimeMillis,
          autoRenewing: purchase.autoRenewing ?? true,
          environment: purchase.environment,
        });
        if (verified.user) setUser(verified.user);
        else await refreshUser();
        refresh();
        toast(copy.activatedMsg);
        return;
      }
      const billing = getPlayBilling();
      if (!billing?.purchaseSubscription) {
        throw new Error(copy.playUnavailable);
      }
      const purchase = await billing.purchaseSubscription({ productId: MOBILE_SUBSCRIPTION_PRODUCT_ID, userId: user.id });
      const verified = await post<{ ok: boolean; user?: any }>('/api/mobile-subscription/google-play/verify', {
        productId: purchase.productId || MOBILE_SUBSCRIPTION_PRODUCT_ID,
        purchaseToken: purchase.purchaseToken,
        orderId: purchase.orderId,
      });
      if (verified.user) setUser(verified.user);
      else await refreshUser();
      refresh();
      toast(copy.activatedMsg);
      return;
    } catch (caught) {
      const msg = (caught as Error)?.message || copy.playUnavailable;
      if (!/cancel/i.test(msg)) toast(msg, true);
    } finally {
      setBusy(false);
    }
  };

  const restorePurchase = async () => {
    if (!user) {
      navigate('/auth?next=/mobile-pass');
      return;
    }
    setRestoring(true);
    try {
      if (iosApp) {
        const apple = getAppleBilling();
        if (!apple?.restorePurchases && !apple?.queryActiveSubscriptions) {
          toast(copy.playUnavailable, true);
          return;
        }
        const res = apple.restorePurchases
          ? await apple.restorePurchases()
          : await apple.queryActiveSubscriptions!();
        const match = (res.purchases || []).find(p => p.productId === MOBILE_SUBSCRIPTION_PRODUCT_ID && p.originalTransactionId);
        if (!match) {
          toast(copy.noActivePurchase, true);
          return;
        }
        const verified = await post<{ ok: boolean; user?: any }>('/api/mobile-subscription/apple/verify', {
          productId: match.productId,
          transactionId: match.transactionId,
          originalTransactionId: match.originalTransactionId,
          signedTransactionInfo: match.signedTransactionInfo,
          expiryTimeMillis: match.expiryTimeMillis,
          autoRenewing: match.autoRenewing ?? true,
          environment: match.environment,
        });
        if (verified.user) setUser(verified.user);
        else await refreshUser();
        refresh();
        toast(copy.activatedMsg);
        return;
      }
      const billing = getPlayBilling();
      if (!billing?.queryActiveSubscriptions) {
        toast(copy.playUnavailable, true);
        return;
      }
      const res = await billing.queryActiveSubscriptions();
      const match = (res.purchases || []).find(p => p.productId === MOBILE_SUBSCRIPTION_PRODUCT_ID && p.purchaseToken);
      if (!match) {
        toast(copy.noActivePurchase, true);
        return;
      }
      const verified = await post<{ ok: boolean; user?: any }>('/api/mobile-subscription/google-play/verify', {
        productId: match.productId,
        purchaseToken: match.purchaseToken,
        orderId: match.orderId,
      });
      if (verified.user) setUser(verified.user);
      else await refreshUser();
      refresh();
      toast(copy.activatedMsg);
    } catch (caught) {
      toast((caught as Error).message, true);
    } finally {
      setRestoring(false);
    }
  };

  const manageAppleSubscription = async () => {
    if (!iosApp || managing) return;
    setManaging(true);
    try {
      const apple = getAppleBilling();
      if (!apple?.manageSubscriptions) {
        toast(copy.playUnavailable, true);
        return;
      }
      const res = await apple.manageSubscriptions();
      const match = (res.purchases || []).find(p => p.productId === MOBILE_SUBSCRIPTION_PRODUCT_ID && p.originalTransactionId);
      if (match && user) {
        const verified = await post<{ ok: boolean; user?: any }>('/api/mobile-subscription/apple/verify', {
          productId: match.productId,
          transactionId: match.transactionId,
          originalTransactionId: match.originalTransactionId,
          signedTransactionInfo: match.signedTransactionInfo,
          expiryTimeMillis: match.expiryTimeMillis,
          autoRenewing: match.autoRenewing ?? false,
          environment: match.environment,
        });
        if (verified.user) setUser(verified.user);
        else await refreshUser();
        refresh();
      } else {
        await refreshUser().catch(() => {});
        refresh();
      }
    } catch (caught) {
      toast((caught as Error).message, true);
    } finally {
      setManaging(false);
    }
  };

  const expiryText = subscription?.current_period_end
    ? new Date(subscription.current_period_end).toLocaleDateString()
    : '';

  return (
    <div className="page catalog-page mobile-pass-page">
      <PageTitle eyebrow={copy.eyebrow} title={copy.title} description={copy.subtitle} />

      <section className="panel mobile-pass-hero">
        <div className="mobile-pass-hero-top">
          <div className="mobile-pass-price-wrap">
            <div className="mobile-pass-brand-row">
              <span className="mobile-pass-hero-icon">
                <img src="/images/mobile-pass-icon.png?v=2" alt="" width={56} height={56} />
              </span>
              <span className="mobile-pass-pill">
                <Crown size={15} aria-hidden="true" />
                {active ? copy.activeBadge : copy.eyebrow}
              </span>
            </div>
            <strong className="mobile-pass-price">{copy.priceLabel}</strong>
            {active && expiryText && (
              <small className="muted">
                {subscription?.auto_renew === false ? copy.autoRenewOff(expiryText) : copy.renewsOn(expiryText)}
              </small>
            )}
          </div>
          <div className="mobile-pass-perks">
            {copy.perks.map(item => (
              <div className="mobile-pass-perk-row" key={item}>
                <Check size={15} aria-hidden="true" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mobile-pass-actions">
          {!isNativeApp() ? (
            <div className="panel mobile-exclusive-empty">
              <p className="muted">
                {isZhTW
                  ? '此 HK$88/月 方案與免費片單僅限於 LingYingDrama 手機 App 內訂閱與免費觀看，網頁版維持單集解鎖。'
                  : isZhCN
                    ? '此 HK$88/月 方案与免费片单仅限于 LingYingDrama 手机 App 内订阅与免费观看，网页版维持单集解锁。'
                    : 'This HK$88/month subscription and its free series lineup are exclusive to the LingYingDrama mobile app. Open the Android/iOS app to subscribe.'}
              </p>
            </div>
          ) : active ? (
            <>
              <a href="#mobile-pass-catalog" className="button primary wide">
                <Play size={17} fill="currentColor" />
                {copy.includedHeading} ({data?.included_count ?? 0})
              </a>
              {iosApp && (
                <Button className="button secondary wide" busy={managing} onClick={manageAppleSubscription}>
                  <Settings size={15} />
                  {copy.manageSubBtn}
                </Button>
              )}
            </>
          ) : (
            <Button className="button primary wide" busy={busy} onClick={subscribe}>
              <Sparkles size={17} />
              {user ? copy.subscribeBtn : copy.signInBtn}
            </Button>
          )}
          {isNativeApp() && !active && (
            <Button className="button secondary wide" busy={restoring} onClick={restorePurchase}>
              <RotateCcw size={15} />
              {copy.restoreBtn}
            </Button>
          )}
        </div>
        <p className="field-hint mobile-pass-legal">
          <ShieldCheck size={14} aria-hidden="true" />
          <span>
            {iosApp
              ? (isZhTW
                ? `訂閱將透過您的 Apple 帳號扣款（${formattedPeriodPrice}），並於當期結束前 24 小時內自動續訂，除非提前至少 24 小時於 Apple 帳號設定中取消。 `
                : isZhCN
                  ? `订阅将通过您的 Apple 账户扣款（${formattedPeriodPrice}），并于本期结束前 24 小时内自动续订，除非提前至少 24 小时在 Apple 账户设置中取消。 `
                  : isJa
                    ? `お支払いは購入確定時に Apple Account に課金され（${formattedPeriodPrice}）、現在の期間終了の 24 時間前までに Apple Account の設定から解約しない限り自動更新されます。 `
                    : isKo
                      ? `결제는 구매 확인 시 Apple 계정에 청구되며(${formattedPeriodPrice}), 현재 기간 종료 최소 24시간 전에 Apple 계정 설정에서 해지하지 않으면 자동 갱신됩니다. `
                      : `Payment will be charged to your Apple Account at confirmation of purchase and automatically renews at ${formattedPeriodPrice} unless canceled at least 24 hours before the end of the current period in Apple Account Settings. `)
              : (isZhTW
                ? '訂閱方案僅解鎖管理員精選之手機會員片單，隨時可於 Google Play 或帳戶設定中取消。'
                : isZhCN
                  ? '订阅方案仅解锁管理员精选之手机会员片单，随时可于 Google Play 或账户设置中取消。'
                  : 'Unlocks all curated Mobile Pass series at HK$88/month. Non-included series remain available via one-time unlocks. ')}
            <Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link>
          </span>
        </p>
      </section>

      <section className="catalog-section" id="mobile-pass-catalog">
        <div className="section-heading">
          <div>
            <h2>{copy.includedHeading}</h2>
            <p>{copy.includedCount(data?.included_count ?? 0)}</p>
          </div>
        </div>
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} retry={refresh} />
        ) : data?.series.length ? (
          <div className="poster-grid browse-grid">
            {data.series.map(s => (
              <SeriesCard series={s} key={s.id} />
            ))}
          </div>
        ) : (
          <Empty title={isZhTW ? '尚未設定手機會員片單' : 'No series selected yet'} />
        )}
      </section>
    </div>
  );
}
