import type {CheckoutChoice} from '../shared/wechat-pay';
import { createContext,useContext,useEffect,useRef,useState,type ReactNode } from 'react';
import { Check, AlertCircle, X, ShieldCheck } from 'lucide-react';
import { api,post } from './api';
import { closeExternalBrowser, getAppleBilling, getNativeToken, isIOSApp, isNativeApp, openExternalUrl, setNativeToken } from './native';
import { MOBILE_SUBSCRIPTION_PRODUCT_ID } from '../shared/mobile-subscription';
import type { User } from '../shared/config';
import type {CreatorPassConsent} from '../shared/creator-pass-consent';
import { useI18n } from './i18n';
import {useDefaultSearchMetadata} from './useSearchMetadata';
import { Modal } from './ui';
import {FundingReward,validFundingCreditQuote,type FundingCreditQuote} from './components/FundingReward';
interface AppConfig {paymentMethods?:{wechatPay:boolean};creatorPassConsent?:{policyVersion:string;disclosureVersion:string};withdrawalPolicy?:{minimumCents:number;feeCents:number;processingMinDays:number;processingMaxDays:number};passPromotion?:{enabled:boolean};brand:string;paymentsMode:string;paymentsReady?:boolean;sandbox?:boolean;paymentsTestMode?:boolean;payoutsEnabled?:boolean;uploadsEnabled?:boolean;usdToHkd:number;demo:boolean;limits:Record<string,number>;runtime?:string;videoFormats?:string[];episodeUpload?:{mode:'multipart'|'chunked';chunkBytes?:number};walletFunding?:{presetAmountsCents:number[];rewards:Array<{amountCents:number;bonusCents:number}>;offerVersion:string};auth?:{wechat?:boolean;google:boolean;apple?:boolean;email?:boolean;requireEmailVerification?:boolean}}
interface Toast {id:number;message:string;error:boolean}
interface Checkout {demo?:boolean;paymentId?:string;amount_cents?:number;currency?:string;url?:string;alreadyPaid?:boolean;funding?:FundingCreditQuote}
const Context=createContext<{user:User|null;ready:boolean;config:AppConfig;setUser:(u:User|null)=>void;refreshUser:()=>Promise<void>;toast:(m:string,error?:boolean)=>void;checkout:(kind:'activation'|'funding',cents?:number,promoCode?:string,promoRevision?:number,consent?:CreatorPassConsent,choice?:CheckoutChoice)=>Promise<void>}>({user:null,ready:false,config:{brand:'LingYing',paymentsMode:'disabled',usdToHkd:7.8,demo:false,limits:{}},setUser:()=>{},refreshUser:async()=>{},toast:()=>{},checkout:async()=>{}});
export function AppProvider({children}:{children:ReactNode}){
  const {t,locale}=useI18n();const[user,setUser]=useState<User|null>(null);const[ready,setReady]=useState(false);
  const[config,setConfig]=useState<AppConfig>({brand:'LingYing',paymentsMode:'disabled',usdToHkd:7.8,demo:false,limits:{}});
  const[toasts,setToasts]=useState<Toast[]>([]);const[payment,setPayment]=useState<Checkout|null>(null);const[busy,setBusy]=useState(false);
  const lastAppleSyncRef=useRef(0);
  const syncAppleEntitlement=async(currentUser:User|null,force=false)=>{
    if(!isIOSApp()||!currentUser||!getNativeToken())return;
    const now=Date.now();
    if(!force&&now-lastAppleSyncRef.current<120_000)return;
    lastAppleSyncRef.current=now;
    const apple=getAppleBilling();
    if(!apple?.queryActiveSubscriptions)return;
    try{
      const res=await apple.queryActiveSubscriptions();
      const match=(res.purchases||[]).find(p=>p.productId===MOBILE_SUBSCRIPTION_PRODUCT_ID&&p.originalTransactionId&&p.signedTransactionInfo);
      if(!match)return;
      const sub=currentUser.mobile_subscription;
      const serverEndMs=sub?.current_period_end?Date.parse(sub.current_period_end):0;
      const needsSync=!sub?.active||(typeof match.expiryTimeMillis==='number'&&match.expiryTimeMillis>serverEndMs+60_000)||(typeof match.autoRenewing==='boolean'&&match.autoRenewing!==!!sub.auto_renew);
      if(!needsSync)return;
      const verified=await post<{ok:boolean;user?:User}>('/api/mobile-subscription/apple/verify',{
        productId:match.productId,
        transactionId:match.transactionId,
        originalTransactionId:match.originalTransactionId,
        signedTransactionInfo:match.signedTransactionInfo,
        expiryTimeMillis:match.expiryTimeMillis,
        autoRenewing:match.autoRenewing??true,
        environment:match.environment,
      });
      if(verified.user)setUser(verified.user);
    }catch{
      // Silent background sync; explicit Restore Purchase remains available in Shop/MobilePass.
    }
  };
  const refreshUser=async()=>{
    if(isNativeApp()&&!getNativeToken()){setUser(null);return;}
    const d=await api('/api/auth/me');setUser(d.user);
    void syncAppleEntitlement(d.user,false);
  };
  useEffect(()=>{
    const native=isNativeApp();
    const authTask=native&&!getNativeToken()?Promise.resolve().then(()=>setUser(null)):api('/api/auth/me').then(d=>{setUser(d.user);void syncAppleEntitlement(d.user,true);});
    Promise.all([authTask,api<AppConfig>('/api/config').then(setConfig)]).catch(()=>{}).finally(()=>setReady(true));
  },[]);
  useEffect(()=>{
    if(!isNativeApp())return;
    const sync=()=>{if(document.visibilityState==='visible'&&getNativeToken())void refreshUser().catch(()=>{});};
    document.addEventListener('visibilitychange',sync);
    window.addEventListener('focus',sync);
    const appPlugin=(window as any).Capacitor?.Plugins?.App;
    let urlHandle:any;
    if(appPlugin?.addListener){
      void Promise.resolve(appPlugin.addListener('appUrlOpen',async({url}:{url?:string})=>{
        if(!url||!url.startsWith('lingying://auth-callback'))return;
        await closeExternalBrowser();
        try{
          const parsed=new URL(url);
          const code=parsed.searchParams.get('code');
          const err=parsed.searchParams.get('error');
          if(err){
            window.dispatchEvent(new CustomEvent('lingying:oauth-error',{detail:{error:err}}));
            return;
          }
          if(code){
            const res=await post<{ok:boolean;session_token?:string;user?:User;next?:string}>('/api/auth/mobile-exchange',{code});
            if(res.session_token)setNativeToken(res.session_token);
            if(res.user){
              setUser(res.user);
              window.dispatchEvent(new CustomEvent('lingying:oauth-success',{detail:{next:res.next||'/',name:res.user.name}}));
            }
          }
        }catch{
          window.dispatchEvent(new CustomEvent('lingying:oauth-error',{detail:{error:'google_failed'}}));
        }
      })).then(h=>{urlHandle=h;});
    }
    return()=>{document.removeEventListener('visibilitychange',sync);window.removeEventListener('focus',sync);urlHandle?.remove?.();};
  },[]);
  useDefaultSearchMetadata(locale,!!config.sandbox);
  const toast=(message:string,error=false)=>{const id=Date.now()+Math.random();setToasts(v=>[...v.slice(-2),{id,message,error}]);window.setTimeout(()=>setToasts(v=>v.filter(x=>x.id!==id)),5500);};
  const checkout=async(kind:'activation'|'funding',cents=1000,promoCode?:string,promoRevision?:number,consent?:CreatorPassConsent,choice?:CheckoutChoice)=>{if(isIOSApp())throw new Error(t('paymentUnavailable'));if(user?.payment_review)throw new Error(t('paymentReviewTitle'));if(config.paymentsMode==='disabled'||config.paymentsReady===false)throw new Error(t('paymentUnavailable'));const result=await post<Checkout>('/api/payments/checkout',{kind,amount_cents:cents,language:locale,...(choice?{payment_method:choice.method,...(choice.fundingQuoteId?{funding_quote_id:choice.fundingQuoteId}:{})}:{}),...(kind==='activation'&&consent?{creator_consent:consent}:{}),...(kind==='activation'&&promoCode?{promo_code:promoCode,...(promoRevision===undefined?{}:{promo_revision:promoRevision})}:{})});if(result.url){await openExternalUrl(result.url);return;}if(result.alreadyPaid){await refreshUser();toast(t('paymentSuccess'));return;}setPayment(result);};
  const confirmDemo=async()=>{if(!payment?.paymentId)return;setBusy(true);try{const d=await post(`/api/payments/${payment.paymentId}/demo-confirm`);setUser(d.user);setPayment(null);toast(t('paymentSuccess'));}catch(e){toast((e as Error).message,true);}finally{setBusy(false);}};
  const paymentFunding=payment?.currency==='usd'&&validFundingCreditQuote(payment.funding)&&payment.funding.amountCents===payment.amount_cents?payment.funding:undefined;
  return <Context.Provider value={{user,ready,config,setUser,refreshUser,toast,checkout}}>{children}
    <div className="toast-stack" aria-live="polite">{toasts.map(item=><div className={`toast ${item.error?'toast-error':''}`} key={item.id}>{item.error?<AlertCircle size={18}/>:<Check size={18}/>}<span>{item.message}</span><button className="icon-button" aria-label={t('close')} onClick={()=>setToasts(v=>v.filter(x=>x.id!==item.id))}><X size={15}/></button></div>)}</div>
    <Modal open={!!payment} onClose={()=>!busy&&setPayment(null)} title={t('testPayment')}><div className="payment-symbol"><ShieldCheck size={32}/></div><p className="muted">{t('testPaymentBody')}</p><div className="checkout-total"><span>{t('amount')}</span><strong>{payment?.currency==='hkd'?'HK$':'US$'}{((payment?.amount_cents||0)/100).toFixed(2)}</strong></div>{paymentFunding&&<FundingReward quote={paymentFunding}/>}<button className="button primary wide" disabled={busy} onClick={confirmDemo}>{busy?t('loading'):t('confirmTest')}</button><button className="button ghost wide" disabled={busy} onClick={()=>setPayment(null)}>{t('cancel')}</button></Modal>
  </Context.Provider>;
}
export const useApp=()=>useContext(Context);
