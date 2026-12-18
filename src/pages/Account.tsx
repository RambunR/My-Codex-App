import {WechatMark} from '../components/WechatMark';
import type {CheckoutMethod as Method,WechatFundingQuote} from '../../shared/wechat-pay';
import {CheckoutMethod} from '../components/CheckoutMethod';
import { useEffect,useRef,useState,type FormEvent } from 'react';
import { Link,useLocation,useNavigate,useSearchParams } from 'react-router-dom';
import { ArrowUpRight,ArrowRight,Eye,EyeOff,Mail,LockKeyhole,Sparkles,Wallet,Plus,ArrowDownLeft,ArrowUpRight as ArrowOut,Check,ShieldCheck,Clapperboard,Globe2,LogOut,Download,UserRound,ChevronDown,Film,Gift,ShoppingBag,Trash2,Settings } from 'lucide-react';
import { api,apiUrl,post,useApi,ApiError } from '../api';
import { clearNativeToken, getAppleBilling, isIOSApp, isNativeApp, openExternalUrl } from '../native';
import { MobileWalletPackages } from '../components/GooglePlayWalletPackages';
import { useApp } from '../context';
import { useI18n,type Key } from '../i18n';
import { AuthGate,Avatar,Brand,Button,Empty,ErrorState,Loading,PageTitle,Modal } from '../ui';
import { LANGUAGES,usd,MIN_WALLET_FUNDING_CENTS,MAX_WALLET_FUNDING_CENTS } from '../../shared/config';
import { parseUsdCents } from '../../shared/money';
import {DramioPassCard} from '../components/DramioPass';
import {FundingReward,type FundingCreditQuote} from '../components/FundingReward';
import {PaymentReviewNotice} from '../components/PaymentReview';
import { COMPANY_NAME,CONTACT_EMAIL,CONTACT_HREF } from '../company';
import {LegalPolicy} from '../components/LegalPolicy';
import '../account-auth.css';

const safeNext=(value:string|null)=>{
  if(!value?.startsWith('/')||value.startsWith('//')||/[\\\u0000-\u0020]/.test(value))return '/';
  try{const url=new URL(value,window.location.origin);if(url.origin!==window.location.origin||url.pathname.startsWith('//')||url.pathname==='/auth'||url.pathname==='/api'||url.pathname.startsWith('/api/'))return '/';return url.pathname+url.search+url.hash;}catch{return '/';}
};
const googleErrorKeys:Record<string,Key>={
  wechat_cancelled:'wechatCancelled',wechat_failed:'wechatFailed',wechat_expired:'wechatExpired',wechat_identity_conflict:'wechatConflict',wechat_account_changed:'wechatExpired',
  google_cancelled:'googleCancelled',google_failed:'googleFailed',google_expired:'googleExpired',
  google_email_exists:'googleEmailExists',google_identity_conflict:'googleIdentityConflict',google_account_changed:'googleAccountChanged',
  apple_cancelled:'appleCancelled',apple_failed:'appleFailed',apple_expired:'appleExpired',
  apple_email_exists:'appleEmailExists',apple_identity_conflict:'appleIdentityConflict',apple_account_changed:'appleAccountChanged',
};
function GoogleMark(){return <svg className="google-mark" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.89-1.74 2.98-4.3 2.98-7.36Z"/><path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.05.96-3.38.96-2.61 0-4.82-1.76-5.61-4.13H3.04v2.59A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.39 13.91a6 6 0 0 1 0-3.82V7.5H3.04a10 10 0 0 0 0 9l3.35-2.59Z"/><path fill="#EA4335" d="M12 5.96c1.47 0 2.79.51 3.83 1.51l2.87-2.87A9.62 9.62 0 0 0 12 2a10 10 0 0 0-8.96 5.5l3.35 2.59A5.96 5.96 0 0 1 12 5.96Z"/></svg>;}
export function Auth(){
  const[params]=useSearchParams();const mode=params.get('mode');
  if(mode==='forgot'||mode==='reset'||mode==='verify'||mode==='resend')return <EmailAccountAction mode={mode} key={mode}/>;
  if(mode==='wechat-register')return <WechatRegistration/>;
  return <SignInAuth/>;
}
type EmailActionMode='forgot'|'reset'|'verify'|'resend';
const emailErrorKey=(error:unknown):Key=>error instanceof ApiError&&error.code==='MAIL_UNAVAILABLE'?'emailUnavailable':error instanceof ApiError&&error.code==='EMAIL_TOKEN_INVALID'?'emailTokenInvalid':error instanceof ApiError&&error.code==='RATE_LIMIT'?'emailRequestRateLimited':'emailRequestFailed';
function AuthArtwork(){return <aside className="auth-art auth-art-phoenix" lang="en"><img src="/images/auth-phoenix-background.webp" width={1024} height={1536} alt="" decoding="async"/><div className="auth-phoenix-copy"><h2>Fall into a<br/>new world.</h2><p>Discover extraordinary short dramas from creators everywhere.</p><span>EN · 繁 · 日本語 · 한국어 · +17</span></div></aside>;}
function EmailAccountAction({mode}:{mode:EmailActionMode}){
  const{t,locale}=useI18n();const{user,setUser,refreshUser,config}=useApp();const[params]=useSearchParams();const location=useLocation();const navigate=useNavigate();
  const[token,setToken]=useState(()=>new URLSearchParams(location.hash.slice(1)).get('token')??params.get('token')??'');const[email,setEmail]=useState('');const[password,setPassword]=useState('');const[confirmation,setConfirmation]=useState('');
  const[busy,setBusy]=useState(false);const[error,setError]=useState('');const[result,setResult]=useState<Key|null>(null);
  const next=safeNext(params.get('next'));const sendsEmail=mode==='forgot'||mode==='resend';const tokenMissing=!sendsEmail&&!token;
  const emailEnabled=!!config.auth?.email;const canSubmit=!busy&&(!sendsEmail||emailEnabled)&&!tokenMissing;
  // Keep the bearer token only in component memory, not in navigation history or links.
  useEffect(()=>{const fragment=new URLSearchParams(location.hash.slice(1));const incoming=fragment.get('token')??params.get('token');if(incoming!==null){setToken(incoming);setError('');setResult(null);const clean=new URLSearchParams(params);clean.delete('token');fragment.delete('token');navigate({pathname:location.pathname,search:clean.size?'?'+clean.toString():'',hash:fragment.size?'#'+fragment.toString():''},{replace:true});}},[params.get('token'),location.hash]);
  const actionLink=(action:string)=>'/auth?'+new URLSearchParams({mode:action,next}).toString();
  const titles:Record<EmailActionMode,Key>={forgot:'forgotPasswordTitle',reset:'resetPasswordTitle',verify:'verifyEmailTitle',resend:'resendVerification'};
  const bodies:Record<EmailActionMode,Key>={forgot:'forgotPasswordBody',reset:'resetPasswordBody',verify:'verifyEmailBody',resend:'resendVerificationBody'};
  const actions:Record<EmailActionMode,Key>={forgot:'sendResetLink',reset:'updatePassword',verify:'verifyEmailAction',resend:'resendVerification'};
  const completed=(mode==='reset'||mode==='verify')&&!!result;
  const submit=async(event:FormEvent)=>{
    event.preventDefault();if(!canSubmit||completed)return;setError('');setResult(null);
    if(mode==='reset'&&password!==confirmation){setError(t('passwordMismatch'));return;}
    setBusy(true);
    try{
      if(sendsEmail){await post(`/api/auth/${mode==='forgot'?'forgot-password':'resend-verification'}`,{email,language:locale});setResult('emailRequestReceived');}
      else if(mode==='reset'){await post('/api/auth/reset-password',{token,password});setPassword('');setConfirmation('');setToken('');setUser(null);setResult('passwordResetSuccess');}
      else{await post('/api/auth/verify-email',{token});setToken('');setResult('emailVerifiedSuccess');if(user)await refreshUser().catch(()=>{});}
    }catch(caught){setError(t(emailErrorKey(caught)));}finally{setBusy(false);}
  };
  return <div className="auth-page"><section className="auth-form-panel auth-recovery-panel">
    <span className="eyebrow"><Mail size={15} aria-hidden="true"/> LingYing</span><h1>{t(titles[mode])}</h1><p>{t(bodies[mode])}</p>
    {result&&<div className="auth-email-status" role="status"><Check size={18} aria-hidden="true"/><span>{t(result)}</span></div>}
    {!completed&&<form onSubmit={submit}>
      {sendsEmail&&<label className="field">{t('email')}<div className="input-icon"><Mail size={17} aria-hidden="true"/><input name="email" aria-label={t('email')} type="email" autoComplete="email" value={email} onChange={event=>setEmail(event.target.value)} required maxLength={254} placeholder="you@example.com"/></div></label>}
      {mode==='reset'&&!tokenMissing&&<><label className="field">{t('newPassword')}<input aria-label={t('newPassword')} name="password" type="password" autoComplete="new-password" value={password} onChange={event=>setPassword(event.target.value)} required minLength={10} maxLength={128} placeholder={t('passwordHint')}/></label><label className="field">{t('confirmNewPassword')}<input aria-label={t('confirmNewPassword')} name="confirmation" type="password" autoComplete="new-password" value={confirmation} onChange={event=>setConfirmation(event.target.value)} required minLength={10} maxLength={128}/></label></>}
      {sendsEmail&&!emailEnabled&&<p className="auth-availability" role="status">{t('emailUnavailable')}</p>}
      {tokenMissing&&<p className="form-error" role="alert">{t('emailTokenInvalid')}</p>}
      {error&&<p className="form-error" role="alert">{error}</p>}
      <Button className="button primary wide" busy={busy} type="submit" disabled={!canSubmit}>{t(actions[mode])}<ArrowRight size={16}/></Button>
    </form>}
    <div className="auth-recovery-links"><Link to={actionLink('login')}>{t('backToSignIn')}</Link>{mode==='reset'&&<Link to={actionLink('forgot')}>{t('requestNewLink')}</Link>}{mode==='verify'&&<Link to={actionLink('resend')}>{t('resendVerification')}</Link>}{mode==='verify'&&result&&user&&<Link to="/account">{t('returnToAccount')}</Link>}</div>
  </section><AuthArtwork/></div>;
}
function SignInAuth(){
  const{t,locale}=useI18n();const{user,setUser,toast,config}=useApp();const[params,setParams]=useSearchParams();const navigate=useNavigate();
  const register=params.get('mode')==='register';const[show,setShow]=useState(false);const[busy,setBusy]=useState(false);const[error,setError]=useState('');
  const[name,setName]=useState('');const[email,setEmail]=useState('');const[password,setPassword]=useState('');const[terms,setTerms]=useState(false);const next=safeNext(params.get('next'));
  const[verificationPendingEmail,setVerificationPendingEmail]=useState('');const[unverifiedEmail,setUnverifiedEmail]=useState('');const[resendBusy,setResendBusy]=useState(false);const[resendSent,setResendSent]=useState(false);
  const callbackError=params.get('error');const oauthError=callbackError?t(googleErrorKeys[callbackError]||'googleFailed'):'';
  const native=isNativeApp();
  const googleUrl=apiUrl('/api/auth/google/start?'+new URLSearchParams({next,language:locale,...(native?{mobile:'1'}:{})}).toString());
  const wechatUrl=apiUrl('/api/auth/wechat/start?'+new URLSearchParams({next,language:locale}).toString());
  const appleUrl=apiUrl('/api/auth/apple/start?'+new URLSearchParams({next,language:locale,...(native?{mobile:'1'}:{})}).toString());
  const startExternalOAuth=(url:string)=>(event:React.MouseEvent)=>{
    if(!native)return;
    event.preventDefault();
    void openExternalUrl(url);
  };
  const recoveryLink=(mode:string)=>'/auth?'+new URLSearchParams({mode,next}).toString();
  useEffect(()=>{if(user){if(callbackError)toast(t(googleErrorKeys[callbackError]||'googleFailed'),true);navigate(next,{replace:true});}},[user]);
  const resendVerificationEmail=async(targetEmail:string)=>{
    if(!targetEmail||resendBusy)return;
    setResendBusy(true);setResendSent(false);
    try{await post('/api/auth/resend-verification',{email:targetEmail,language:locale});setResendSent(true);toast(t('emailRequestReceived'));}
    catch(caught){setError(t(emailErrorKey(caught)));}finally{setResendBusy(false);}
  };
  const submit=async(e:FormEvent)=>{e.preventDefault();if(register&&!terms){setError(t('termsRequired'));return;}setBusy(true);setError('');setUnverifiedEmail('');setResendSent(false);if(callbackError){const p=new URLSearchParams(params);p.delete('error');setParams(p,{replace:true});}try{const d=await post<any>(`/api/auth/${register?'register':'login'}`,{name,email,password,language:locale});if(d.verification_required){setVerificationPendingEmail(d.email||email);setPassword('');return;}setUser(d.user);toast(`${t('welcome')}, ${d.user.name}`);navigate(next,{replace:true});}catch(e){if(e instanceof ApiError&&e.code==='EMAIL_NOT_VERIFIED'){setUnverifiedEmail(email.trim());setError(t('emailNotVerifiedLoginError'));}else{setError((e as Error).message);}}finally{setBusy(false);}};
  const toggle=()=>{const p=new URLSearchParams(params);p.set('mode',register?'login':'register');p.delete('error');setParams(p);setError('');setUnverifiedEmail('');setVerificationPendingEmail('');setResendSent(false);};
  if(verificationPendingEmail){
    return <div className="auth-page"><section className="auth-form-panel auth-recovery-panel">
      <span className="eyebrow"><Mail size={15} aria-hidden="true"/> LingYing</span>
      <h1>{t('verifyEmailPendingTitle')}</h1>
      <p>{t('verifyEmailPendingBody').replace('{email}',verificationPendingEmail)}</p>
      {resendSent&&<div className="auth-email-status" role="status"><Check size={18} aria-hidden="true"/><span>{t('emailRequestReceived')}</span></div>}
      {error&&<div className="form-error" role="alert">{error}</div>}
      <Button type="button" className="button primary wide" busy={resendBusy} onClick={()=>resendVerificationEmail(verificationPendingEmail)}>{t('resendVerification')}</Button>
      <div className="auth-recovery-links"><button type="button" className="button ghost" onClick={()=>{setVerificationPendingEmail('');const p=new URLSearchParams(params);p.set('mode','login');setParams(p);}}>{t('backToSignIn')}</button></div>
    </section><AuthArtwork/></div>;
  }
  return <div className="auth-page"><section className="auth-form-panel">
    <span className="eyebrow"><span className="tiny-dot"/> {t('originals')}</span><h1>{register?t('joinTitle'):t('welcomeBack')}</h1><p>{t('authSubtitle')}</p>
    <div className="auth-tabs"><button className={!register?'active':''} onClick={()=>register&&toggle()}>{t('signIn')}</button><button className={register?'active':''} onClick={()=>!register&&toggle()}>{t('signUp')}</button></div>
    {oauthError&&<div className="form-error google-callback-error" role="alert">{oauthError}{(callbackError==='google_email_exists'||callbackError==='apple_email_exists')&&<button type="button" onClick={()=>{const p=new URLSearchParams(params);p.set('mode','login');setParams(p);}}>{t('signIn')}<ArrowRight size={14}/></button>}</div>}
    <div className="google-auth-options auth-provider-options">{config.auth?.google&&<a className="button google-button wide" href={googleUrl} onClick={startExternalOAuth(googleUrl)}><GoogleMark/>{t('continueGoogle')}</a>}{config.auth?.apple?<a className="button apple-button wide" href={appleUrl} onClick={startExternalOAuth(appleUrl)}>{t('continueApple')}</a>:!native&&<><button className="button apple-button wide" type="button" disabled aria-describedby="apple-availability">{t('continueApple')}</button><p id="apple-availability" className="auth-availability">{t('appleUnavailable')}</p></>}{config.auth?.wechat?<><a className="button wechat-button wide" href={wechatUrl} onClick={startExternalOAuth(wechatUrl)}><WechatMark/>{t('continueWechat')}</a><p className="wechat-qr-hint">{t('wechatQrHint')}</p></>:!native&&<><button className="button wechat-button wide" type="button" disabled aria-describedby="wechat-availability"><WechatMark/>{t('continueWechat')}</button><p id="wechat-availability" className="auth-availability">{t('wechatUnavailable')}</p></>}<p className="google-legal">{t('googleLegalIntro')} <Link to="/terms" target={native?undefined:'_blank'} rel={native?undefined:'noopener noreferrer'}>{t('terms')}</Link> {t('googleLegalJoin')} <Link to="/privacy" target={native?undefined:'_blank'} rel={native?undefined:'noopener noreferrer'}>{t('privacy')}</Link>.</p><div className="auth-divider"><span>{t('orEmail')}</span></div></div>
    <form onSubmit={submit}>
      {register&&<label className="field">{t('name')}<div className="input-icon"><UserRound size={17}/><input name="name" autoComplete="name" value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={60} placeholder={t('name')}/></div></label>}
      <label className="field">{t('email')}<div className="input-icon"><Mail size={17}/><input name="email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="you@example.com" maxLength={254}/></div></label>
      <label className="field">{t('password')}<div className="input-icon"><LockKeyhole size={17}/><input id="auth-password" aria-label={t('password')} name="password" type={show?'text':'password'} autoComplete={register?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} required minLength={register?10:1} maxLength={128} placeholder={register?t('passwordHint'):'••••••••••'}/><button type="button" className="icon-button" onClick={()=>setShow(x=>!x)} aria-label={t(show?'hidePassword':'showPassword')}>{show?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
      {register&&<label className="checkbox-label"><input type="checkbox" checked={terms} onChange={e=>setTerms(e.target.checked)} required/><span>{t('agreeTerms')} <Link to="/terms" target="_blank">↗</Link></span></label>}
      {error&&<div className="form-error" role="alert">{error}</div>}
      {unverifiedEmail&&config.auth?.email&&<Button type="button" className="button secondary wide" busy={resendBusy} onClick={()=>resendVerificationEmail(unverifiedEmail)}>{t('resendVerification')}</Button>}
      {resendSent&&<div className="auth-email-status" role="status"><Check size={18} aria-hidden="true"/><span>{t('emailRequestReceived')}</span></div>}
      <Button className="button primary wide auth-submit" busy={busy} type="submit">{t(register?'signUp':'signIn')}<ArrowRight size={17}/></Button>
    </form>
    <div className="auth-recovery-links"><Link to={recoveryLink('forgot')}>{t('forgotPassword')}</Link><Link to={recoveryLink('resend')}>{t('resendVerification')}</Link></div>
    {register&&config.auth?.email&&<p className="auth-availability">{t(config.auth?.requireEmailVerification?'verifyEmailBeforeLogin':'registrationVerificationHint')}</p>}
    <p className="auth-switch">{t(register?'haveAccount':'noAccount')} <button onClick={toggle}>{t(register?'signIn':'signUp')}</button></p>
    {!native&&<div className="auth-guest"><Link to="/browse">{t('browseStories')}<ArrowUpRight size={14}/></Link><span>{t('freeAccess')}</span></div>}
  </section>{!native&&<AuthArtwork/>}</div>;
}
function WechatRegistration(){
  const{t}=useI18n();const{user,setUser,toast,config}=useApp();const navigate=useNavigate();const[params]=useSearchParams();
  const{data,loading,error}=useApi<{registration:{name:string;language:string;next:string;expiresAt:number;emailVerificationAvailable:boolean}}>('/api/auth/wechat/registration');
  const[name,setName]=useState(''),[email,setEmail]=useState(''),[terms,setTerms]=useState(false),[busy,setBusy]=useState(false),[failure,setFailure]=useState('');
  const[code,setCode]=useState(''),[sentEmail,setSentEmail]=useState(''),[sending,setSending]=useState(false),[codeNotice,setCodeNotice]=useState(false);const emailInput=useRef<HTMLInputElement>(null);
  const codeReady=sentEmail===email.toLowerCase()&&/^\d{6}$/.test(code);
  const next=safeNext(data?.registration.next??params.get('next'));
  const restart=apiUrl('/api/auth/wechat/start?'+new URLSearchParams({next,language:data?.registration.language||'en'}));
  useEffect(()=>{if(data)setName(data.registration.name);},[data]);
  useEffect(()=>{if(user)navigate(next,{replace:true});},[user,next]);
  const sendCode=async()=>{if(busy||sending||!data?.registration.emailVerificationAvailable||!emailInput.current?.reportValidity())return;setSending(true);setFailure('');setCodeNotice(false);try{await post('/api/auth/wechat/registration/email',{email});setSentEmail(email.toLowerCase());setCode('');setCodeNotice(true);}catch(caught){setFailure(t(caught instanceof ApiError&&caught.code==='WECHAT_EMAIL_EXISTS'?'wechatEmailExists':caught instanceof ApiError&&caught.code==='MAIL_UNAVAILABLE'?'wechatEmailUnavailable':caught instanceof ApiError&&caught.code==='RATE_LIMIT'?'emailRequestRateLimited':'wechatFailed'));}finally{setSending(false);}};
  const submit=async(event:FormEvent)=>{event.preventDefault();if(!terms||busy||!data||!codeReady){if(!terms)setFailure(t('termsRequired'));return;}setBusy(true);setFailure('');try{const result=await post('/api/auth/wechat/register',{name,email,terms,code});setUser(result.user);toast(`${t('welcome')}, ${result.user.name}`);navigate(safeNext(result.next),{replace:true});}catch(caught){setFailure(t(caught instanceof ApiError&&caught.code==='WECHAT_EMAIL_EXISTS'?'wechatEmailExists':caught instanceof ApiError&&caught.code==='WECHAT_REGISTRATION_EXPIRED'?'wechatExpired':caught instanceof ApiError&&caught.code==='WECHAT_ALREADY_REGISTERED'?'wechatConflict':caught instanceof ApiError&&caught.code==='WECHAT_EMAIL_CODE_INVALID'?'wechatCodeInvalid':'wechatFailed'));}finally{setBusy(false);}};
  return <div className="auth-page wechat-registration"><section className="auth-form-panel"><span className="eyebrow"><WechatMark/> WeChat</span><h1>{t('wechatRegisterTitle')}</h1><p>{t('wechatRegisterBody')}</p>{loading?<Loading/>:error?<p className="form-error" role="alert">{t('wechatExpired')}</p>:<form onSubmit={submit}>
    <label className="field">{t('name')}<input name="name" autoComplete="name" value={name} onChange={event=>setName(event.target.value)} minLength={2} maxLength={60} required disabled={busy}/></label>
    <label className="field">{t('email')}<input ref={emailInput} name="email" type="email" autoComplete="email" value={email} onChange={event=>{setEmail(event.target.value);setSentEmail('');setCode('');setCodeNotice(false);}} maxLength={254} required disabled={busy||sending}/></label>
    <Button type="button" className="button secondary wide" busy={sending} disabled={busy||!data?.registration.emailVerificationAvailable} onClick={sendCode}>{t('wechatSendCode')}</Button>
    {data?.registration.emailVerificationAvailable===false&&<p className="auth-availability" role="status">{t('wechatEmailUnavailable')}</p>}
    {codeNotice&&<p className="auth-email-status" role="status">{t('wechatCodeSent')}</p>}
    <label className="field">{t('wechatEmailCode')}<input name="code" type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={event=>setCode(event.target.value.replace(/\D/g,'').slice(0,6))} minLength={6} maxLength={6} pattern="[0-9]{6}" required disabled={busy||!sentEmail}/></label>
    <label className="checkbox-label"><input name="terms" type="checkbox" checked={terms} onChange={event=>setTerms(event.target.checked)} required disabled={busy}/><span>{t('agreeTerms')} <Link to="/terms" target="_blank" rel="noopener noreferrer">↗</Link> · <Link to="/privacy" target="_blank" rel="noopener noreferrer">{t('privacy')}</Link></span></label>
    {failure&&<p className="form-error" role="alert">{failure}</p>}<Button type="submit" className="button primary wide" busy={busy} disabled={!terms||!codeReady||sending}>{t('signUp')}<ArrowRight size={17}/></Button>
  </form>}<div className="wechat-registration-links"><Link to={'/auth?'+new URLSearchParams({next})}>{t('backToSignIn')}</Link>{error&&config.auth?.wechat&&<a href={restart}>{t('continueWechat')}</a>}</div></section><AuthArtwork/></div>;
}
export function WalletPage(){return <AuthGate><WalletContent/></AuthGate>;}
function WalletContent(){
  const{t,locale}=useI18n();const{user,refreshUser,checkout,toast,config}=useApp();const iosApp=isIOSApp();const[amount,setAmount]=useState('10');const[busy,setBusy]=useState(false);const[params,setParams]=useSearchParams();const{data,loading,error,refresh}=useApi<any>('/api/wallet');const returnTo=params.get('return');
  const minimum=Number.isFinite(config.limits.minWalletFundingUsd)?Math.round(config.limits.minWalletFundingUsd*100):MIN_WALLET_FUNDING_CENTS;
  const maximum=Number.isFinite(config.limits.maxWalletFundingUsd)?Math.min(Math.round(config.limits.maxWalletFundingUsd*100),MAX_WALLET_FUNDING_CENTS):MAX_WALLET_FUNDING_CENTS;
  const amountCents=parseUsdCents(amount);const validAmount=amountCents!==null&&amountCents>=minimum&&amountCents<=maximum;
  const paymentsAvailable=config.paymentsMode!=='disabled'&&config.paymentsReady!==false&&!user?.payment_review;
  const[method,setMethod]=useState<Method>('card');const[wechatQuote,setWechatQuote]=useState<WechatFundingQuote|null>(null);const[quoteError,setQuoteError]=useState('');const[quoteRevision,setQuoteRevision]=useState(0);
  const wechatAvailable=config.paymentMethods?.wechatPay===true&&config.paymentsMode==='stripe';const useWechat=wechatAvailable&&method==='wechat_pay';
  const freshQuote=useWechat&&wechatQuote?.amountUsdCents===amountCents&&wechatQuote.expiresAt>Date.now()?wechatQuote:null;
  useEffect(()=>{setWechatQuote(null);setQuoteError('');if(!useWechat||!validAmount||!paymentsAvailable)return;let active=true;const controller=new AbortController();const timer=setTimeout(()=>{api<{quote:WechatFundingQuote}>('/api/payments/wechat/quote',{method:'POST',body:JSON.stringify({amount_cents:amountCents}),signal:controller.signal}).then(result=>{if(active)setWechatQuote(result.quote);}).catch(error=>{if(active)setQuoteError(error.message);});},300);return()=>{active=false;clearTimeout(timer);controller.abort();};},[useWechat,amountCents,validAmount,paymentsAvailable,user?.id,quoteRevision]);
  const reconciled=useRef('');
  useEffect(()=>{if(!wechatQuote)return;const timer=setTimeout(()=>{setWechatQuote(null);setQuoteError(t('wechatRefresh'));},Math.max(0,wechatQuote.expiresAt-Date.now()));return()=>clearTimeout(timer);},[wechatQuote]);
  const fundingMessage=(key:'walletFundingHint'|'walletFundingRange')=>t(key).replace('{minimum}',usd(minimum*10000)).replace('{maximum}',usd(maximum*10000));
  const amountError=!amount.trim()?'':amountCents===null?(Number(amount)>maximum/100?fundingMessage('walletFundingRange'):t('walletFundingInvalid')):!validAmount?fundingMessage('walletFundingRange'):'';
  const presets=[...new Set(config.walletFunding?.presetAmountsCents||[1000,2500,5000,10000])].filter(value=>Number.isSafeInteger(value)&&value>=1000&&value>=minimum&&value<=maximum);
  const bonusFor=(cents:number)=>{const bonus=config.walletFunding?.rewards?.find(reward=>reward.amountCents===cents)?.bonusCents;return typeof bonus==='number'&&Number.isSafeInteger(bonus)&&bonus>0&&Number.isSafeInteger(cents+bonus)?bonus:0;};
  const selectedBonus=validAmount?bonusFor(amountCents!):0;
  const selectedQuote:FundingCreditQuote|undefined=validAmount&&selectedBonus>0?{amountCents:amountCents!,bonusCents:selectedBonus,totalCreditCents:amountCents!+selectedBonus,currency:'usd'}:undefined;
  const presetLabel=(cents:number,bonus:number)=>bonus?t('walletRewardPresetLabel').replace('{amount}',usd(cents*10000)).replace('{bonus}',usd(bonus*10000)).replace('{total}',usd((cents+bonus)*10000)):`US$${cents/100}`;
  const amountDescription=['wallet-amount-hint',amountError?'wallet-amount-error':'',selectedQuote?'wallet-reward-note':''].filter(Boolean).join(' ');
  useEffect(()=>{
    const status=params.get('checkout'),session=params.get('session_id');
    const clearCheckout=()=>{const next=new URLSearchParams(params);next.delete('checkout');next.delete('session_id');setParams(next,{replace:true});};
    if(status==='cancelled'){toast(t('paymentCancelled'));clearCheckout();return;}
    if(status==='success'&&session&&reconciled.current!==session){
      reconciled.current=session;let active=true;setBusy(true);
      post('/api/payments/reconcile',{session_id:session})
        .then(async d=>{await refreshUser();if(!active)return;refresh();toast(t(d.paid?'paymentSuccess':'paymentProcessing'));})
        .catch(e=>{if(active)toast((e as Error).message,true);})
        .finally(()=>{if(!active)return;setBusy(false);clearCheckout();});
      return()=>{active=false;};
    }
  },[params.get('checkout'),params.get('session_id')]);
  useEffect(()=>refresh(),[user?.wallet_micros,user?.publisher_active]);
  const topUp=async()=>{if(!validAmount||!paymentsAvailable||busy||useWechat&&!freshQuote)return;setBusy(true);try{await checkout('funding',amountCents!,undefined,undefined,undefined,wechatAvailable?{method:useWechat?'wechat_pay':'card',...(freshQuote?{fundingQuoteId:freshQuote.id}:{})}:undefined);}catch(e){if(e instanceof ApiError&&['WECHAT_QUOTE_EXPIRED','WECHAT_QUOTE_USED'].includes(e.code)){setWechatQuote(null);setQuoteRevision(value=>value+1);toast(t('wechatRefresh'),true);}else toast((e as Error).message,true);}finally{setBusy(false);}};
  const kind=(s:string):Key=>({funding:'addFunds',funding_bonus:'walletRewardLedgerTitle',unlock:'unlock',earning:'earnings',activation:'dramioPass',withdrawal:'requestPayout',withdrawal_refund:'requestPayout'}[s] as Key)||'transactionHistory';
  return <div className="page wallet-page">
    <PageTitle eyebrow={t('account')} title={t('wallet')} description={t('walletBody')}/><PaymentReviewNotice/>
    {returnTo&&<Link to={safeNext(returnTo)} className="back-link"><ArrowRight size={16}/>{t('continueWatching')}</Link>}
    <div className="wallet-grid">
      <section className="balance-card"><div className="balance-card-header"><Wallet size={25}/><span>USD</span></div><span>{t('balance')}</span><strong>{usd(user?.wallet_micros||0)}</strong><p>{t('walletNote')}</p><div className="balance-card-bottom"><span><ShieldCheck size={14}/>{t('setYourPrice')}</span><span>LingYing</span></div><div className="balance-decoration"/></section>
      {isNativeApp() ? (
        <MobileWalletPackages onCredited={refresh} />
      ) : (
      <section className="panel topup-panel">
        <h2>{t('addFunds')}</h2><p id="wallet-amount-hint">{fundingMessage('walletFundingHint')}</p>
        <div className="amount-options wallet-funding-options">{presets.map(cents=>{const bonus=bonusFor(cents);return <button type="button" className={amountCents===cents?'active':''} aria-pressed={amountCents===cents} aria-label={presetLabel(cents,bonus)} key={cents} onClick={()=>setAmount((cents/100).toFixed(2))}>
          <span className="funding-option-amount">US${cents/100}{amountCents===cents&&<Check size={12} aria-hidden="true"/>}</span>
          {bonus>0&&<small className="funding-option-gift"><Gift size={14} aria-hidden="true"/>{t('walletRewardGift').replace('{bonus}',usd(bonus*10000))}</small>}
        </button>;})}</div>
        <label className="field">{t('amount')} (USD)<div className="money-input"><span>US$</span><input type="text" inputMode="decimal" autoComplete="off" value={amount} onChange={e=>setAmount(e.target.value)} aria-label={t('amount')} aria-describedby={amountDescription} aria-invalid={!!amountError} placeholder="10.00" maxLength={20}/></div></label>
        {amountError&&<p id="wallet-amount-error" className="form-error" role="alert">{amountError}</p>}
        {wechatAvailable&&<CheckoutMethod value={method} onChange={setMethod} disabled={busy||!paymentsAvailable}/>}
        {useWechat&&<div className="wechat-quote" aria-live="polite">{freshQuote?<><strong>{t('wechatCharge').replace('{amount}',`HK$${(freshQuote.amountHkdCents/100).toFixed(2)}`)}</strong><p>{t('wechatCredit').replace('{amount}',(freshQuote.amountUsdCents/100).toFixed(2))}</p><p>{t('wechatRate').replace('{rate}',String(freshQuote.rateMicros/1_000_000))}</p><p>{t('wechatConversion')}</p></>:quoteError?<><p className="form-error" role="alert">{quoteError}</p><button type="button" className="button secondary small" disabled={busy} onClick={()=>setQuoteRevision(value=>value+1)}>{t('retry')}</button></>:validAmount?<p>{t('loading')}</p>:null}</div>}
        {selectedQuote&&<FundingReward quote={selectedQuote} noteId="wallet-reward-note"/>}
        <Button className="button primary wide" busy={busy} disabled={!validAmount||!paymentsAvailable||useWechat&&!freshQuote} onClick={topUp}><Plus size={17}/>{t('addFunds')}{amountCents!==null&&<> · {useWechat&&freshQuote?`HK$${(freshQuote.amountHkdCents/100).toFixed(2)}`:usd(amountCents*10000)}</>}</Button>
        <p className="field-hint">{t('zeroSubscriptionNote')}</p>
        {(config.paymentsMode==='demo'||config.paymentsTestMode)&&<p className="payment-disclosure"><ShieldCheck size={14}/>{t(config.paymentsTestMode?'stripeTestPaymentBody':'testPaymentBody')}</p>}
        {!paymentsAvailable&&!user?.payment_review&&<p className="form-error">{t('paymentUnavailable')}</p>}
      </section>
      )}
    </div>
    <section className="panel ledger-panel"><div className="panel-heading"><h2>{t('transactionHistory')}</h2><Wallet size={18}/></div>{loading?<Loading/>:error?<ErrorState error={error} retry={refresh}/>:data?.ledger.length?<div className="ledger-list">{data.ledger.map((item:any)=><div key={item.id} className="ledger-row">
      <span className={`ledger-icon ${item.kind==='funding_bonus'?'funding-bonus':item.amount_micros>0?'positive':''}`}>{item.kind==='funding_bonus'?<Gift size={19} aria-hidden="true"/>:item.amount_micros>0?<ArrowDownLeft size={19}/>:<ArrowOut size={19}/>}</span>
      <div><strong>{t(kind(item.kind))}</strong><p>{item.kind==='activation'?t('passNoMonthly'):item.kind==='funding'?t('walletNote'):item.kind==='funding_bonus'?t('walletRewardLedgerBody'):item.description}</p></div>
      <time>{new Date(item.created_at.replace(' ','T')+'Z').toLocaleDateString()}</time><strong className={item.amount_micros>0?'green-text':''}>{item.kind==='activation'?(Number.isSafeInteger(item.payment_amount_cents)&&item.payment_currency==='hkd'?`HK$${(item.payment_amount_cents/100).toFixed(2)}`:t('dramioPass')):`${item.amount_micros>0?'+':''}${usd(item.amount_micros)}`}</strong>
    </div>)}</div>:<Empty title={t('noTransactions')} icon="film"/>}</section>
  </div>;
}
export function Account(){return <AuthGate><AccountContent/></AuthGate>;}
function EmailVerificationPanel(){
  const{user,config}=useApp();const{t,locale}=useI18n();const[busy,setBusy]=useState(false);const[requested,setRequested]=useState(false);const[error,setError]=useState('');
  const verified=!!user?.email_verified;const enabled=!!config.auth?.email;
  const resend=async()=>{if(!user||verified||!enabled||busy)return;setBusy(true);setError('');try{await post('/api/auth/resend-verification',{email:user.email,language:locale});setRequested(true);}catch(caught){setError(t(emailErrorKey(caught)));}finally{setBusy(false);}};
  return <section className="panel email-verification-panel" data-state={verified?'verified':'unverified'}><div className="email-verification-heading"><Mail size={19} aria-hidden="true"/><h2>{t('verifyEmailTitle')}</h2><span className="email-verification-badge">{verified&&<Check size={12} aria-hidden="true"/>}{t(verified?'emailVerified':'emailNotVerified')}</span></div><p>{t('emailVerificationBody')}</p>{!verified&&<><Button className="button secondary" busy={busy} disabled={!enabled} onClick={resend}>{t('resendVerification')}</Button>{!enabled&&<p className="auth-availability">{t('emailUnavailable')}</p>}{requested&&<div className="auth-email-status" role="status"><Check size={18} aria-hidden="true"/><span>{t('emailRequestReceived')}</span></div>}{error&&<p className="form-error" role="alert">{error}</p>}</>}</section>;
}
interface AccountIdentities {wechat?:{linked:boolean};google:{linked:boolean;email?:string};apple?:{linked:boolean;email?:string};password:boolean}
function AccountContent(){
  const{user,setUser,toast,config}=useApp();const{locale,setLocale,t}=useI18n();const[name,setName]=useState(user?.name||'');const[language,setLanguage]=useState(locale);const[busy,setBusy]=useState(false);const[loggingOut,setLoggingOut]=useState(false);const navigate=useNavigate();const[params,setParams]=useSearchParams();
  useEffect(()=>{setLanguage(locale);},[locale]);
  const googleEnabled=!!config.auth?.google;const appleEnabled=!!config.auth?.apple;const wechatEnabled=!!config.auth?.wechat;const identities=useApi<AccountIdentities>(googleEnabled||appleEnabled||wechatEnabled?'/api/account/identities':undefined);
  const[linkOpen,setLinkOpen]=useState(false);const[linkProvider,setLinkProvider]=useState<'google'|'apple'|'wechat'>('google');const[linkPassword,setLinkPassword]=useState('');const[linkBusy,setLinkBusy]=useState(false);const[linkError,setLinkError]=useState('');
  const[deleteOpen,setDeleteOpen]=useState(false);const[deletePassword,setDeletePassword]=useState('');const[deleteEmailConfirm,setDeleteEmailConfirm]=useState('');const[deleteText,setDeleteText]=useState('');const[deleteBusy,setDeleteBusy]=useState(false);const[deleteError,setDeleteError]=useState('');
  const iosApp=isIOSApp();
  const isZhTW=locale==='zh-TW';const isZhCN=locale==='zh-CN';const isJa=locale==='ja';const isKo=locale==='ko';
  const delCopy={
    btn:isZhTW?'刪除帳號':isZhCN?'删除账号':isJa?'アカウントを削除':isKo?'계정 삭제':'Delete Account',
    title:isZhTW?'永久刪除帳號':isZhCN?'永久删除账号':isJa?'アカウントを完全に削除':isKo?'계정 영구 삭제':'Delete Account Permanently',
    body:isZhTW?'此操作無法復原。您的個人資料、登入連線、我的片單與觀看紀錄將被永久清除。':isZhCN?'此操作无法撤回。您的个人资料、登录会话、我的片单与观看记录将被永久清除。':isJa?'この操作は取り消せません。プロフィール、ログイン情報、マイリスト、視聴履歴が完全に削除されます。':isKo?'이 작업은 되돌릴 수 없습니다. 프로필, 로그인 세션, 내 목록 및 시청 기록이 영구적으로 삭제됩니다.':'This action cannot be undone. Your profile, active sessions, saved list, and watch history will be permanently removed.',
    subWarn:isZhTW?'您目前有生效中的 Apple 手機月費通行證。刪除帳號不會自動取消 Apple 訂閱，請先透過 Apple 帳號設定取消續訂。':isZhCN?'您当前有生效中的 Apple 手机月费通行证。删除账号不会自动取消 Apple 订阅，请先通过 Apple 账户设置取消续订。':isJa?'現在有効な Apple サブスクリプションがあります。アカウントを削除しても自動更新は停止されないため、先に Apple Account 設定から解約してください。':isKo?'현재 활성화된 Apple 구독이 있습니다. 계정을 삭제해도 Apple 자동 결제가 취소되지 않으므로 먼저 Apple 구독 설정에서 해지해 주세요.':'You have an active Apple Mobile Pass subscription. Deleting your account does not cancel Apple billing—please cancel your subscription in Apple Account Settings first.',
    manageSub:isZhTW?'前往管理 / 取消 Apple 訂閱':isZhCN?'前往管理 / 取消 Apple 订阅':isJa?'Apple サブスクリプションを管理・解約':isKo?'Apple 구독 관리 / 해지':'Manage / Cancel Apple Subscription',
    typeHint:isZhTW?'請輸入 DELETE 以確認刪除':isZhCN?'请输入 DELETE 以确认删除':isJa?'確認のため DELETE と入力してください':isKo?'확인을 위해 DELETE 를 입력하세요':'Type DELETE to confirm',
    emailHint:isZhTW?'請輸入您的帳號電郵以確認':isZhCN?'请输入您的账号邮箱以确认':isJa?'確認のためメールアドレスを入力':isKo?'확인을 위해 계정 이메일 입력':'Enter your account email to confirm',
    pwdHint:isZhTW?'輸入目前密碼':isZhCN?'输入当前密码':isJa?'現在のパスワードを入力':isKo?'현재 비밀번호 입력':'Current password',
    confirmBtn:isZhTW?'確認永久刪除帳號':isZhCN?'确认永久删除账号':isJa?'アカウントを完全に削除する':isKo?'계정 영구 삭제 확인':'Permanently Delete Account',
    doneToast:isZhTW?'您的帳號已永久刪除。':isZhCN?'您的账号已永久删除。':isJa?'アカウントを削除しました。':isKo?'계정이 영구적으로 삭제되었습니다.':'Your account has been permanently deleted.',
  };
  const closeDelete=()=>{if(!deleteBusy){setDeleteOpen(false);setDeletePassword('');setDeleteEmailConfirm('');setDeleteText('');setDeleteError('');}};
  const submitDeleteAccount=async(e:FormEvent)=>{
    e.preventDefault();
    if(deleteBusy)return;
    if(deleteText.trim().toUpperCase()!=='DELETE'){setDeleteError(delCopy.typeHint);return;}
    setDeleteBusy(true);setDeleteError('');
    try{
      const hasPwd=identities.data?.password!==false;
      await post('/api/account/delete',{
        confirm:'DELETE',
        ...(hasPwd?{password:deletePassword}:{email:deleteEmailConfirm}),
      });
      clearNativeToken();
      setUser(null);
      setDeleteOpen(false);
      toast(delCopy.doneToast);
      navigate(isNativeApp()?'/auth':'/',{replace:true});
    }catch(caught){
      setDeleteError((caught as Error).message);
    }finally{
      setDeleteBusy(false);
    }
  };
  useEffect(()=>{const error=params.get('error');if(error||params.get('google')==='linked'||params.get('apple')==='linked'||params.get('wechat')==='linked'){toast(error?t(googleErrorKeys[error]||'googleFailed'):t(params.get('wechat')==='linked'?'wechatConnected':params.get('apple')==='linked'?'appleLinkedSuccess':'googleLinkedSuccess'),!!error);const clean=new URLSearchParams(params);clean.delete('error');clean.delete('google');clean.delete('apple');clean.delete('wechat');setParams(clean,{replace:true});}},[params.get('error'),params.get('google'),params.get('apple'),params.get('wechat')]);
  const save=async(e:FormEvent)=>{e.preventDefault();setBusy(true);try{const d=await api('/api/account',{method:'PATCH',body:JSON.stringify({name,language})});setUser(d.user);setLocale(language);toast(t('savedSuccess'));}catch(e){toast((e as Error).message,true);}finally{setBusy(false);}};
  const logout=async()=>{if(loggingOut)return;setLoggingOut(true);try{await post('/api/auth/logout');setUser(null);navigate('/');}catch(e){toast((e as Error).message,true);}finally{setLoggingOut(false);}};
  const install=async()=>{const event=(window as any).aidramioInstallEvent;if(event){await event.prompt();const result=await event.userChoice;(window as any).aidramioInstallEvent=null;if(result.outcome==='accepted')toast(t('done'));}else toast(t('installHint'));};
  const connectProvider=async(e:FormEvent)=>{e.preventDefault();setLinkBusy(true);setLinkError('');try{const result=await post<{url:string}>(`/api/auth/${linkProvider}/link`,{password:linkPassword,next:'/account',language:locale});setLinkPassword('');window.location.assign(result.url);}catch(error){setLinkError(error instanceof ApiError&&['INVALID_LOGIN','INVALID_PASSWORD'].includes(error.code)?t('googleLinkInvalidPassword'):t(linkProvider==='wechat'?'wechatFailed':linkProvider==='apple'?'appleFailed':'googleFailed'));setLinkBusy(false);}};
  const closeLink=()=>{if(!linkBusy){setLinkOpen(false);setLinkPassword('');setLinkError('');}};
  return <div className="page account-page"><PageTitle title={t('account')} description={t('preferences')}/><PaymentReviewNotice/><DramioPassCard/><div className="account-grid"><div>
    <section className="panel"><div className="profile-intro"><Avatar name={user!.name}/><div><div className="account-profile-heading"><h2>{user!.name}</h2>{user!.role==='admin'&&<span className="account-admin-role"><ShieldCheck size={13} aria-hidden="true"/>{t('adminAccountRole' as Key)}</span>}</div><p>{user!.email}</p></div></div><form onSubmit={save}><label className="field">{t('name')}<input value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={60} required/></label><label className="field">{t('language')}<select value={language} onChange={e=>setLanguage(e.target.value as any)}>{LANGUAGES.map(l=><option key={l.code} value={l.code}>{l.name}</option>)}</select></label><Button className="button primary" busy={busy} type="submit">{t('saveProfile')}</Button></form></section>
    <EmailVerificationPanel/>
    {(googleEnabled||appleEnabled||wechatEnabled)&&<section className="panel sign-in-methods"><h2>{t('signInMethods')}</h2>{identities.loading?<Loading/>:identities.error?<ErrorState error={identities.error} retry={identities.refresh}/>:<>{googleEnabled&&<div className="account-provider-method">{identities.data?.google.linked?<div className="google-linked"><div className="google-linked-heading"><GoogleMark/><strong>{t('googleConnected')}</strong><Check size={17}/></div>{identities.data.google.email&&<p className="google-linked-email">{identities.data.google.email}</p>}<p className="muted">{t('googleLinkedNotice')}</p></div>:<><p className="muted">{t('googleLinkBody')}</p>{identities.data?.password&&<button className="button google-button" type="button" onClick={()=>{setLinkProvider('google');setLinkPassword('');setLinkError('');setLinkOpen(true);}}><GoogleMark/>{t('connectGoogle')}</button>}</>}</div>}{appleEnabled&&<div className="account-provider-method">{identities.data?.apple?.linked?<div className="google-linked"><div className="google-linked-heading"><strong>{t('appleConnected')}</strong><Check size={17}/></div>{identities.data.apple.email&&<p className="google-linked-email">{identities.data.apple.email}</p>}<p className="muted">{t('appleLinkedNotice')}</p></div>:<><p className="muted">{t('appleLinkBody')}</p>{identities.data?.password&&<button className="button apple-button" type="button" onClick={()=>{setLinkProvider('apple');setLinkPassword('');setLinkError('');setLinkOpen(true);}}>{t('connectApple')}</button>}</>}</div>}{wechatEnabled&&<div className="account-provider-method">{identities.data?.wechat?.linked?<div className="google-linked"><div className="google-linked-heading"><WechatMark/><strong>{t('wechatConnected')}</strong><Check size={17}/></div></div>:<><p className="muted">{t('wechatLinkBody')}</p>{!user?.email_verified&&<p className="field-hint">{t('wechatLinkVerifyEmail')} <Link to="/auth?mode=resend">{t('resendVerification')}</Link></p>}{identities.data?.password&&user?.email_verified&&<button className="button wechat-button" type="button" onClick={()=>{setLinkProvider('wechat');setLinkPassword('');setLinkError('');setLinkOpen(true);}}><WechatMark/>{t('connectWechat')}</button>}</>}</div>}</>}</section>}
  </div><div><section className="panel account-links"><Link to="/shop"><img className="nav-custom-icon nav-custom-icon-md" src="/images/nav-shop.png" alt="" width={26} height={26}/><span>{locale==='zh-TW'?'商店（通行證與儲值）':locale==='zh-CN'?'商店（通行证与充值）':'Shop Corner'}<small>{usd(user!.wallet_micros)} · {user!.mobile_subscription?.active?(locale==='zh-TW'?'會員生效中':locale==='zh-CN'?'会员生效中':'Pass Active'):'HK$88/mo'}</small></span><ArrowUpRight size={18}/></Link><Link to="/mobile-pass"><img className="nav-custom-icon nav-custom-icon-md" src="/images/mobile-pass-icon.png?v=2" alt="" width={26} height={26}/><span>{locale==='zh-TW'?'手機月費通行證':locale==='zh-CN'?'手机月费通行证':'Mobile Pass'}<small>{user!.mobile_subscription?.active?(locale==='zh-TW'?'生效中':locale==='zh-CN'?'生效中':'Active'):'HK$88 / mo'}</small></span><ArrowUpRight size={18}/></Link><Link to="/wallet"><img className="nav-custom-icon nav-custom-icon-md" src="/images/nav-wallet.png" alt="" width={26} height={26}/><span>{t('wallet')} · {locale==='zh-TW'?'儲值加值':locale==='zh-CN'?'钱包充值':'Add Funding'}<small>{usd(user!.wallet_micros)}</small></span><ArrowUpRight size={18}/></Link><Link to="/studio"><img className="nav-custom-icon nav-custom-icon-md" src="/images/creator-pass-icon.png?v=2" alt="" width={26} height={26}/><span>{t('studio')}</span><ArrowUpRight size={18}/></Link>{!isNativeApp()&&<button onClick={install}><Download size={20}/><span>{t('installApp')}</span><ArrowUpRight size={18}/></button>}{user!.role==='admin'&&<Link to="/admin"><ShieldCheck size={20}/><span>{t('admin')}</span><ArrowUpRight size={18}/></Link>}<button className="danger-text" onClick={logout}><LogOut size={20}/><span>{t('signOut')}</span></button>{user!.role!=='admin'&&<button type="button" className="danger-text" onClick={()=>{setDeleteError('');setDeletePassword('');setDeleteEmailConfirm('');setDeleteText('');setDeleteOpen(true);}}><Trash2 size={20}/><span>{delCopy.btn}</span></button>}{isNativeApp()&&<div className="native-legal-links"><Link to="/help">{t('help')}</Link><Link to="/terms">{t('terms')}</Link><Link to="/privacy">{t('privacy')}</Link></div>}</section><div className="account-note"><Sparkles size={22}/><h3>{t('aiWelcome')}</h3><p>{t('aiWelcomeBody')}</p></div></div></div>
    <Modal open={linkOpen} onClose={closeLink} title={t(linkProvider==='wechat'?'connectWechat':linkProvider==='apple'?'connectApple':'connectGoogle')}><p className="muted google-link-intro">{t(linkProvider==='wechat'?'wechatLinkBody':linkProvider==='apple'?'appleLinkBody':'googleLinkBody')}</p><form onSubmit={connectProvider}><label className="field">{t(linkProvider==='apple'?'appleLinkPassword':'googleLinkPassword')}<input type="password" autoComplete="current-password" value={linkPassword} onChange={e=>setLinkPassword(e.target.value)} maxLength={128} required autoFocus/></label>{linkError&&<div className="form-error" role="alert">{linkError}</div>}<Button type="submit" className={`button ${linkProvider==='wechat'?'wechat-button':linkProvider==='apple'?'apple-button':'google-button'} wide`} busy={linkBusy}>{linkProvider==='google'&&<GoogleMark/>}{linkProvider==='wechat'&&<WechatMark/>}{t(linkProvider==='wechat'?'connectWechat':linkProvider==='apple'?'appleLinkAction':'googleLinkAction')}</Button><button className="button ghost wide" type="button" disabled={linkBusy} onClick={closeLink}>{t('cancel')}</button></form></Modal>
    <Modal open={deleteOpen} onClose={closeDelete} title={delCopy.title}>
      <p className="muted google-link-intro">{delCopy.body}</p>
      {iosApp&&user?.mobile_subscription?.active&&(
        <div className="form-error" role="note" style={{marginBottom:14}}>
          <p style={{margin:'0 0 8px'}}>{delCopy.subWarn}</p>
          <button type="button" className="button secondary small" onClick={()=>{void getAppleBilling()?.manageSubscriptions?.();}}>
            <Settings size={14}/>{delCopy.manageSub}
          </button>
        </div>
      )}
      <form onSubmit={submitDeleteAccount}>
        {identities.data?.password===false?(
          <label className="field">{delCopy.emailHint}<input type="email" autoComplete="email" value={deleteEmailConfirm} onChange={e=>setDeleteEmailConfirm(e.target.value)} placeholder={user?.email} maxLength={254} required autoFocus/></label>
        ):(
          <label className="field">{delCopy.pwdHint}<input type="password" autoComplete="current-password" value={deletePassword} onChange={e=>setDeletePassword(e.target.value)} maxLength={128} required autoFocus/></label>
        )}
        <label className="field">{delCopy.typeHint}<input type="text" autoComplete="off" autoCapitalize="characters" value={deleteText} onChange={e=>setDeleteText(e.target.value)} placeholder="DELETE" maxLength={16} required/></label>
        {deleteError&&<div className="form-error" role="alert">{deleteError}</div>}
        <Button type="submit" className="button primary wide" busy={deleteBusy} disabled={deleteText.trim().toUpperCase()!=='DELETE'}>{delCopy.confirmBtn}</Button>
        <button className="button ghost wide" type="button" disabled={deleteBusy} onClick={closeDelete}>{t('cancel')}</button>
      </form>
    </Modal>
  </div>;
}
export function InfoPage({type}:{type:'help'|'terms'|'privacy'}){
  const{t}=useI18n();
  if(type!=='help')return <LegalPolicy type={type}/>;
  const sections=[
    [t('watch'),t('freeAccess')+' '+t('guestBody')],
    [t('unlock'),t('walletNote')+' '+t('pricingBody')],
    [t('activate'),t('activationBody')+' '+t('storageIncluded')],
    [t('uploadEpisodes'),t('uploadRules')+' '+t('languageHint')],
    [t('requestPayout'),t('payoutBody')+' '+t('exchangeNote')],
    [t('aiStories'),t('aiWelcomeBody')],
    [t('requestStorage'),t('storageBody')],
  ];
  return <div className="page info-page"><PageTitle eyebrow="LingYing" title={t('help')} description={t('heroSubtitle')}/><section className="panel company-contact" aria-labelledby="company-contact-heading"><h2 id="company-contact-heading">{COMPANY_NAME}</h2><address><a href={CONTACT_HREF}><Mail size={18} aria-hidden="true"/>{CONTACT_EMAIL}</a></address></section><div className="info-sections">{sections.map(([title,body])=><details className="faq-item" key={title}><summary>{title}<ChevronDown size={18}/></summary><p>{body}</p></details>)}</div></div>;
}
