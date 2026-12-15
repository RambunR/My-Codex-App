import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Crown, ExternalLink, RotateCcw, Sparkles, Wallet } from 'lucide-react';
import { post, useApi } from '../api';
import { useApp } from '../context';
import { useI18n } from '../i18n';
import { getPlayBilling, isNativeApp, openExternalUrl } from '../native';
import { Button, PageTitle } from '../ui';
import { GooglePlayWalletPackages } from '../components/GooglePlayWalletPackages';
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
  const { data: subData, refresh: refreshSub } = useApi<MobileSubResponse>('/api/mobile-subscription');
  const [subBusy, setSubBusy] = useState(false);
  const [subRestoring, setSubRestoring] = useState(false);

  const isZhTW = locale === 'zh-TW';
  const isZhCN = locale === 'zh-CN';
  const isJa = locale === 'ja';
  const isKo = locale === 'ko';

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
    historyLink: isZhTW ? '交易紀錄' : isZhCN ? '交易记录' : isJa ? '履歴' : isKo ? '거래 내역' : 'History',
    passTitle: isZhTW ? '靈映手機月費通行證' : isZhCN ? '灵映手机月费通行证' : isJa ? 'LingYing モバイルパス' : isKo ? 'LingYing 모바일 패스' : 'LingYing Mobile Pass',
    passPrice: isZhTW ? 'HK$88 / 月' : isZhCN ? 'HK$88 / 月' : isJa ? 'HK$88 / 月' : isKo ? 'HK$88 / 월' : 'HK$88 / month',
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
    subscribeBtn: isZhTW ? '立即訂閱 · HK$88 / 月' : isZhCN ? '立即订阅 · HK$88 / 月' : isJa ? '登録する · HK$88 / 月' : isKo ? '구독하기 · HK$88 / 월' : 'Subscribe · HK$88 / month',
    viewLineupBtn: isZhTW ? '查看本月免費片單' : isZhCN ? '查看本月免费片单' : isJa ? '対象作品を見る' : isKo ? '이달의 무료 작품 보기' : 'View Included Dramas',
    restoreSubBtn: isZhTW ? '恢復訂閱' : isZhCN ? '恢复订阅' : isJa ? '購入を復元' : isKo ? '구독 복원' : 'Restore Subscription',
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

  const subscribePass = async () => {
    if (!user) {
      navigate('/auth?next=/shop');
      return;
    }
    if (subBusy || passActive) return;
    setSubBusy(true);
    try {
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
      toast(isZhTW ? '手機月費通行證已開通！' : 'Mobile Pass activated!');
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
    const billing = getPlayBilling();
    if (!billing?.queryActiveSubscriptions) return;
    setSubRestoring(true);
    try {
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
      toast(isZhTW ? '已恢復手機月費通行證！' : 'Mobile Pass restored!');
    } catch (caught) {
      toast((caught as Error).message, true);
    } finally {
      setSubRestoring(false);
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
      </section>

      <section className="panel shop-pass-card">
        <div className="shop-pass-head">
          <div>
            <span className="mobile-pass-pill">
              <Crown size={14} aria-hidden="true" />
              {passActive ? copy.passActive : 'MOBILE PASS'}
            </span>
            <h2>{copy.passTitle}</h2>
          </div>
          <strong className="shop-pass-price">{copy.passPrice}</strong>
        </div>
        <p className="muted">{copy.passDesc}</p>
        <div className="shop-pass-actions">
          {native ? (
            passActive ? (
              <Link to="/mobile-pass" className="button primary wide">
                <Check size={16} />
                {copy.viewLineupBtn} ({subData?.included_count ?? 0})
              </Link>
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
      </section>

      {native ? (
        <GooglePlayWalletPackages />
      ) : (
        <section className="panel shop-web-wallet-cta">
          <h2>{isZhTW ? '網頁錢包儲值' : 'Web Wallet Top-Up'}</h2>
          <p className="muted">
            {isZhTW
              ? '前往錢包頁面使用信用卡或微信支付為帳戶儲值。'
              : 'Go to the Wallet page to top up your account via Card or WeChat Pay.'}
          </p>
          <Link to="/wallet" className="button primary">
            <Wallet size={16} />
            {isZhTW ? '前往錢包頁面' : 'Open Wallet'}
          </Link>
        </section>
      )}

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
    </div>
  );
}
