import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Crown, ExternalLink, Plus, RotateCcw, Settings, ShieldCheck, Sparkles, Wallet } from 'lucide-react';
import { post, useApi } from '../api';
import { useApp } from '../context';
import { useI18n } from '../i18n';
import { getAppleBilling, getPlayBilling, isIOSApp, isNativeApp, openExternalUrl } from '../native';
import { Button, PageTitle } from '../ui';
import { MobileWalletPackages } from '../components/GooglePlayWalletPackages';
import { usd } from '../../shared/config';
import { MOBILE_SUBSCRIPTION_PRODUCT_ID, type MobileSubscriptionState } from '../../shared/mobile-subscription';

interface MobileSubResponse {
  subscription: MobileSubscriptionState;
  included_count: number;
}

export function ShopPage() {
  const { locale } = useI18n();
  const { user, setUser, refreshUser, toast } = useApp();
  const navigate = useNavigate();
  const native = isNativeApp();
  const iosApp = isIOSApp();
  const { data: subData, refresh: refreshSub } = useApi<MobileSubResponse>('/api/mobile-subscription');
  const [subBusy, setSubBusy] = useState(false);
  const [subRestoring, setSubRestoring] = useState(false);
  const [subManaging, setSubManaging] = useState(false);
  const [storePassPrice, setStorePassPrice] = useState('');

  useEffect(() => {
    if (!iosApp) return;
    const apple = getAppleBilling();
    if (!apple?.queryInAppProducts) return;
    apple.queryInAppProducts({ productIds: [MOBILE_SUBSCRIPTION_PRODUCT_ID] })
      .then(res => {
        const match = (res.products || []).find(p => p.productId === MOBILE_SUBSCRIPTION_PRODUCT_ID);
        if (match?.formattedPrice) setStorePassPrice(match.formattedPrice);
      })
      .catch(() => {});
  }, [iosApp]);

  const isZhTW = locale === 'zh-TW';
  const isZhCN = locale === 'zh-CN';
  const isJa = locale === 'ja';
  const isKo = locale === 'ko';
  const unitPassPrice = storePassPrice || 'HK$88';
  const passPeriodUnit = isZhTW || isZhCN || isJa ? '月' : isKo ? '월' : 'month';
  const formattedPassPrice = `${unitPassPrice} / ${passPeriodUnit}`;

  const copy = {
    eyebrow: isZhTW ? '靈映商店' : isZhCN ? '灵映商店' : isJa ? 'ショップ' : isKo ? '스토어' : 'LINGYING SHOP',
    title: isZhTW ? '通行證與錢包儲值' : isZhCN ? '通行证与钱包充值' : isJa ? 'パス＆ウォレットチャージ' : isKo ? '패스 & 지갑 충전' : 'Shop Corner',
    subtitle: isZhTW
      ? '查看目前錢包餘額、訂閱手機月費通行證，或購買觀看點數解鎖付費劇集。'
      : isZhCN
        ? '查看当前钱包余额、订阅手机月费通行证，或购买观看点数解锁付费剧集。'
        : isJa
          ? '残高の確認、モバイルパスの登録、有料ドラマ用チャージをまとめて管理。'
          : isKo
            ? '현재 잔액 확인, 모바일 패스 구독, 유료 드라마 충전 패키지를 한곳에서 이용하세요.'
            : 'Manage your balance, subscribe to Mobile Pass, or top up wallet funds to unlock paid dramas.',
    balanceLabel: isZhTW ? '目前錢包餘額' : isZhCN ? '当前钱包余额' : isJa ? '現在の残高' : isKo ? '현재 지갑 잔액' : 'Current Balance',
    addFundingBtn: isZhTW ? '儲值加值' : isZhCN ? '钱包充值' : isJa ? 'チャージする' : isKo ? '지갑 충전' : 'Add Funding',
    historyLink: isZhTW ? '交易紀錄' : isZhCN ? '交易记录' : isJa ? '履歴' : isKo ? '거래 내역' : 'History',
    passTitle: isZhTW ? '靈映手機月費通行證' : isZhCN ? '灵映手机月费通行证' : isJa ? 'LingYing モバイルパス' : isKo ? 'LingYing 모바일 패스' : 'LingYing Mobile Pass',
    passPrice: formattedPassPrice,
    passDesc: isZhTW
      ? '暢看本月精選 20 部手機會員專屬免費短劇，隨時可取消續訂。'
      : isZhCN
        ? '畅看本月精选 20 部手机会员专属免费短剧，随时可取消续订。'
        : isJa
          ? '今月のモバイル会員限定 20 作品が見放題。いつでも解約可能。'
          : isKo
            ? '이달의 모바일 구독 전용 20편의 드라마를 자유롭게 감상하세요.'
            : 'Watch this month’s curated 20 mobile-exclusive short drama series freely. Cancel anytime.',
    passActive: isZhTW ? '會員生效中' : isZhCN ? '会员生效中' : isJa ? '加入中' : isKo ? '구독 중' : 'Pass Active',
    subscribeBtn: isZhTW ? `立即訂閱 · ${formattedPassPrice}` : isZhCN ? `立即订阅 · ${formattedPassPrice}` : isJa ? `登録する · ${formattedPassPrice}` : isKo ? `구독하기 · ${formattedPassPrice}` : `Subscribe · ${formattedPassPrice}`,
    manageSubBtn: isZhTW ? '管理 / 取消 Apple 訂閱' : isZhCN ? '管理 / 取消 Apple 订阅' : isJa ? 'サブスクリプションを管理・解約' : isKo ? 'Apple 구독 관리 / 해지' : 'Manage / Cancel Subscription',
    viewLineupBtn: isZhTW ? '查看本月免費片單' : isZhCN ? '查看本月免费片单' : isJa ? '対象作品を見る' : isKo ? '이달의 무료 작품 보기' : 'View Included Dramas',
    restoreSubBtn: iosApp
      ? (isZhTW ? '恢復 App Store 購買' : isZhCN ? '恢复 App Store 购买' : isJa ? '購入を復元' : isKo ? '구매 복원' : 'Restore App Store Purchase')
      : (isZhTW ? '恢復訂閱' : isZhCN ? '恢复订阅' : isJa ? '購入を復元' : isKo ? '구독 복원' : 'Restore Subscription'),
    creatorActiveTitle: isZhTW ? '創作者通行證 · 已啟用' : isZhCN ? '创作者通行证 · 已启用' : isJa ? 'クリエイターパス · 有効' : isKo ? '크리에이터 패스 · 활성' : 'Creator Pass · Active',
    creatorActiveBody: isZhTW
      ? '您的創作者權限已啟用，可隨時進入創作者中心管理作品與收益。'
      : isZhCN
        ? '您的创作者权限已启用，可随时进入创作者中心管理作品与收益。'
        : isJa
          ? 'クリエイターパスは有効です。スタジオから作品と収益を管理できます。'
          : isKo
            ? '크리에이터 패스가 활성화되어 있습니다. 스튜디오에서 작품과 수익을 관리하세요.'
            : 'Your Creator Pass is active. Open Creator Studio to manage your series and earnings.',
    openStudioBtn: isZhTW ? '開啟創作者中心' : isZhCN ? '打开创作者中心' : isJa ? 'スタジオを開く' : isKo ? '스튜디오 열기' : 'Open Studio',
    iosWalletTitle: isZhTW ? '帳號雲端錢包餘額' : isZhCN ? '账号云端钱包余额' : isJa ? 'アカウント残高同期' : isKo ? '계정 지갑 잔액 동기화' : 'Synced Account Wallet',
    iosWalletBody: isZhTW
      ? '您帳號中已有的錢包餘額已即時同步，可直接用來解鎖付費劇集；在 iOS App 內可透過 Apple App 內購買訂閱上方手機月費通行證（HK$88 / 月）。'
      : isZhCN
        ? '您账号中已有的钱包余额已实时同步，可直接用来解锁付费剧集；在 iOS App 内可通过 Apple App 内购买订阅上方手机月费通行证（HK$88 / 月）。'
        : isJa
          ? 'アカウントの既存ウォレット残高はリアルタイムで同期され、有料エピソードの解放にご利用いただけます。iOS アプリ内では上記のモバイルパス（HK$88 / 月）を App Store から登録できます。'
          : isKo
            ? '기존 계정 지갑 잔액은 실시간으로 동기화되어 유료 회차 잠금 해제에 바로 사용할 수 있습니다. iOS 앱에서는 위 모바일 패스(HK$88 / 월)를 App Store 인앱 결제로 구독할 수 있습니다.'
            : 'Your existing synced wallet balance is ready to unlock paid episodes anytime. Subscribe to LingYing Mobile Pass (HK$88/month) above via Apple In-App Purchase.',
    creatorTitle: isZhTW ? '想上傳您的原創短劇？' : isZhCN ? '想上传您的原创短剧？' : isJa ? 'オリジナル短編ドラマを配信しませんか？' : isKo ? '나만의 숏드라마를 업로드해 보세요!' : 'Creator Pass · Upload Your Short Drama',
    creatorBody: isZhTW
      ? '前往官方網站 lingyingdrama.com 啟用創作者通行證，上傳您的短劇作品並享有 70% 分潤收益。'
      : isZhCN
        ? '前往官方网站 lingyingdrama.com 启用创作者通行证，上传您的短剧作品并享有 70% 分润收益。'
        : isJa
          ? '公式サイト lingyingdrama.com でクリエイターパスを有効化し、短編ドラマをアップロードして収益化できます。'
          : isKo
            ? '공식 웹사이트 lingyingdrama.com 에서 크리에이터 패스를 활성화하고 숏드라마를 업로드해 수익을 얻어보세요.'
            : 'Visit lingyingdrama.com on the web to activate Creator Pass, upload your short dramas, and earn 70% creator revenue share.',
    creatorBtn: isZhTW ? '前往網站創作者中心' : isZhCN ? '前往网站创作者中心' : isJa ? 'Web スタジオへ' : isKo ? '웹 스튜디오로 이동' : 'Visit lingyingdrama.com',
  };

  const subscription = user?.mobile_subscription || subData?.subscription;
  const passActive = !!subscription?.active;
  const creatorPassActive = !!(user?.dramio_pass?.active ?? user?.publisher_active);

  const subscribePass = async () => {
    if (!user) {
      navigate('/auth?next=/shop');
      return;
    }
    if (subBusy || passActive) return;
    setSubBusy(true);
    try {
      if (iosApp) {
        const apple = getAppleBilling();
        if (!apple?.purchaseSubscription) {
          throw new Error(
            isZhTW
              ? 'App Store 訂閱商品尚未就緒，請確認已安裝最新版 iOS App。'
              : isZhCN
                ? 'App Store 订阅商品尚未就绪，请确认已安装最新版 iOS App。'
                : 'App Store subscription product is currently unavailable. Please ensure you have the latest iOS build installed.',
          );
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
        refreshSub();
        toast(isZhTW ? '手機月費通行證已開通！' : isZhCN ? '手机月费通行证已开通！' : 'Mobile Pass activated!');
        return;
      }
      const billing = getPlayBilling();
      if (!native || !billing?.purchaseSubscription) {
        throw new Error(
          isZhTW
            ? '請於 Google Play 版 LingYingDrama App 內訂閱手機月費通行證。'
            : 'Please open the Google Play LingYingDrama app to subscribe.',
        );
      }
      const purchase = await billing.purchaseSubscription({ productId: MOBILE_SUBSCRIPTION_PRODUCT_ID, userId: user.id });
      const verified = await post<{ ok: boolean; user?: any }>('/api/mobile-subscription/google-play/verify', {
        productId: purchase.productId || MOBILE_SUBSCRIPTION_PRODUCT_ID,
        purchaseToken: purchase.purchaseToken,
        orderId: purchase.orderId,
      });
      if (verified.user) setUser(verified.user);
      else await refreshUser();
      refreshSub();
      toast(isZhTW ? '手機月費通行證已開通！' : isZhCN ? '手机月费通行证已开通！' : 'Mobile Pass activated!');
    } catch (caught) {
      const msg = (caught as Error)?.message || 'Subscription failed.';
      if (!/cancel/i.test(msg)) toast(msg, true);
    } finally {
      setSubBusy(false);
    }
  };

  const restoreSub = async () => {
    if (!user) {
      navigate('/auth?next=/shop');
      return;
    }
    setSubRestoring(true);
    try {
      if (iosApp) {
        const apple = getAppleBilling();
        if (!apple?.restorePurchases && !apple?.queryActiveSubscriptions) {
          toast(
            isZhTW
              ? 'App Store 訂閱商品尚未就緒，請確認已安裝最新版 iOS App。'
              : isZhCN
                ? 'App Store 订阅商品尚未就绪，请确认已安装最新版 iOS App。'
                : 'App Store subscription service is unavailable.',
            true,
          );
          return;
        }
        const res = apple.restorePurchases
          ? await apple.restorePurchases()
          : await apple.queryActiveSubscriptions!();
        const match = (res.purchases || []).find(p => p.productId === MOBILE_SUBSCRIPTION_PRODUCT_ID && p.originalTransactionId);
        if (!match) {
          toast(
            isZhTW
              ? '找不到有效的 App Store 訂閱紀錄。'
              : isZhCN
                ? '未找到有效的 App Store 订阅记录。'
                : 'No active App Store subscription found on this Apple Account.',
            true,
          );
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
        refreshSub();
        toast(isZhTW ? '已恢復手機月費通行證！' : isZhCN ? '已恢复手机月费通行证！' : 'Mobile Pass restored!');
        return;
      }
      const billing = getPlayBilling();
      if (!billing?.queryActiveSubscriptions) return;
      const res = await billing.queryActiveSubscriptions();
      const match = (res.purchases || []).find(p => p.productId === MOBILE_SUBSCRIPTION_PRODUCT_ID && p.purchaseToken);
      if (!match) {
        toast(isZhTW ? '找不到有效的 Google Play 訂閱紀錄。' : 'No active Google Play subscription found.', true);
        return;
      }
      const verified = await post<{ ok: boolean; user?: any }>('/api/mobile-subscription/google-play/verify', {
        productId: match.productId,
        purchaseToken: match.purchaseToken,
        orderId: match.orderId,
      });
      if (verified.user) setUser(verified.user);
      else await refreshUser();
      refreshSub();
      toast(isZhTW ? '已恢復手機月費通行證！' : isZhCN ? '已恢复手机月费通行证！' : 'Mobile Pass restored!');
    } catch (caught) {
      toast((caught as Error).message, true);
    } finally {
      setSubRestoring(false);
    }
  };

  const manageAppleSub = async () => {
    if (!iosApp || subManaging) return;
    setSubManaging(true);
    try {
      const apple = getAppleBilling();
      if (!apple?.manageSubscriptions) {
        toast('Apple subscription management is unavailable on this device.', true);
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
        refreshSub();
      } else {
        await refreshUser().catch(() => {});
        refreshSub();
      }
    } catch (caught) {
      toast((caught as Error).message, true);
    } finally {
      setSubManaging(false);
    }
  };

  return (
    <div className="page shop-page">
      <PageTitle eyebrow={copy.eyebrow} title={copy.title} description={copy.subtitle} />

      <section className="shop-balance-card">
        <div className="shop-balance-top">
          <span className="shop-balance-label">
            <Wallet size={17} aria-hidden="true" />
            {copy.balanceLabel}
          </span>
          <Link to="/wallet" className="shop-history-link">
            {copy.historyLink}
            <ArrowRight size={14} />
          </Link>
        </div>
        <strong className="shop-balance-amount">{usd(user?.wallet_micros || 0)}</strong>
        <div className="shop-balance-pills">
          <span className={`shop-status-pill ${passActive ? 'is-active' : ''}`}>
            <Crown size={13} aria-hidden="true" />
            {passActive ? copy.passActive : copy.passPrice}
          </span>
          <span className="shop-status-pill">USD · 100% Synced</span>
        </div>
        <div className="shop-balance-cta-row">
          {native ? (
            <a href="#shop-funding" className="button primary small shop-add-funding-btn">
              <Plus size={15} />
              {copy.addFundingBtn}
            </a>
          ) : (
            <Link to="/wallet" className="button primary small shop-add-funding-btn">
              <Plus size={15} />
              {copy.addFundingBtn}
            </Link>
          )}
        </div>
      </section>

      <section className="panel shop-pass-card">
        <div className="shop-pass-head">
          <div className="shop-pass-title-row">
            <span className="shop-mobile-pass-icon">
              <img src="/images/mobile-pass-icon.png?v=2" alt="" width={52} height={52} />
            </span>
            <div>
              <span className="mobile-pass-pill">
                <Crown size={14} aria-hidden="true" />
                {passActive ? copy.passActive : 'MOBILE PASS'}
              </span>
              <h2>{copy.passTitle}</h2>
            </div>
          </div>
          <strong className="shop-pass-price">{copy.passPrice}</strong>
        </div>
        <p className="muted">{copy.passDesc}</p>
        <div className="shop-pass-actions">
          {native ? (
            passActive ? (
              <>
                <Link to="/mobile-pass" className="button primary wide">
                  <Check size={16} />
                  {copy.viewLineupBtn} ({subData?.included_count ?? 0})
                </Link>
                {iosApp && (
                  <Button type="button" className="button secondary wide" busy={subManaging} onClick={manageAppleSub}>
                    <Settings size={15} />
                    {copy.manageSubBtn}
                  </Button>
                )}
              </>
            ) : (
              <>
                <Button type="button" className="button primary wide" busy={subBusy} onClick={subscribePass}>
                  <Sparkles size={16} />
                  {copy.subscribeBtn}
                </Button>
                <div className="shop-pass-secondary-row">
                  <Link to="/mobile-pass" className="button secondary small">
                    {copy.viewLineupBtn}
                  </Link>
                  <Button type="button" className="button ghost small" busy={subRestoring} onClick={restoreSub}>
                    <RotateCcw size={14} />
                    {copy.restoreSubBtn}
                  </Button>
                </div>
              </>
            )
          ) : (
            <Link to="/mobile-pass" className="button secondary wide">
              <Crown size={16} />
              {copy.viewLineupBtn}
            </Link>
          )}
        </div>
        {iosApp && (
          <p className="field-hint mobile-pass-legal">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>
              {isZhTW
                ? `訂閱將透過您的 Apple 帳號扣款（${formattedPassPrice}），並於當期結束前 24 小時內自動續訂，除非提前至少 24 小時於 Apple 帳號設定中取消。 `
                : isZhCN
                  ? `订阅将通过您的 Apple 账户扣款（${formattedPassPrice}），并于本期结束前 24 小时内自动续订，除非提前至少 24 小时在 Apple 账户设置中取消。 `
                  : isJa
                    ? `お支払いは購入確定時に Apple Account に課金され（${formattedPassPrice}）、現在の期間終了の 24 時間前までに Apple Account の設定から解約しない限り自動更新されます。 `
                    : isKo
                      ? `결제는 구매 확인 시 Apple 계정에 청구되며(${formattedPassPrice}), 현재 기간 종료 최소 24시간 전에 Apple 계정 설정에서 해지하지 않으면 자동 갱신됩니다. `
                      : `Payment will be charged to your Apple Account at confirmation of purchase and automatically renews at ${formattedPassPrice} unless canceled at least 24 hours before the end of the current period in Apple Account Settings. `}
              <Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link>
            </span>
          </p>
        )}
      </section>

      {native ? (
        <MobileWalletPackages id="shop-funding" />
      ) : (
        <section className="panel shop-web-wallet-cta" id="shop-funding">
          <h2>{isZhTW ? '網頁錢包儲值' : 'Web Wallet Top-Up'}</h2>
          <p className="muted">
            {isZhTW
              ? '前往錢包頁面使用信用卡或微信支付為帳戶儲值。'
              : 'Go to the Wallet page to top up your account via Card or WeChat Pay.'}
          </p>
          <Link to="/wallet" className="button primary">
            <Wallet size={16} />
            {copy.addFundingBtn}
          </Link>
        </section>
      )}

      {iosApp ? (
        creatorPassActive && (
          <section className="panel shop-creator-promo">
            <div className="shop-creator-icon">
              <img src="/images/creator-pass-icon.png?v=2" alt="" width={46} height={46} />
            </div>
            <div className="shop-creator-copy">
              <h3>{copy.creatorActiveTitle}</h3>
              <p>{copy.creatorActiveBody}</p>
            </div>
            <Link to="/studio" className="button secondary small">
              {copy.openStudioBtn}
              <ArrowRight size={14} />
            </Link>
          </section>
        )
      ) : (
        <section className="panel shop-creator-promo">
          <div className="shop-creator-icon">
            <img src="/images/creator-pass-icon.png?v=2" alt="" width={46} height={46} />
          </div>
          <div className="shop-creator-copy">
            <h3>{copy.creatorTitle}</h3>
            <p>{copy.creatorBody}</p>
          </div>
          {native ? (
            <button
              type="button"
              className="button secondary small"
              onClick={() => void openExternalUrl('https://lingyingdrama.com/studio')}
            >
              {copy.creatorBtn}
              <ExternalLink size={14} />
            </button>
          ) : (
            <Link to="/studio" className="button secondary small">
              {copy.creatorBtn}
              <ArrowRight size={14} />
            </Link>
          )}
        </section>
      )}
    </div>
  );
}
