import './drive-import.css';
import { useEffect,useRef,useState } from 'react';
import { Link,NavLink,Outlet,useLocation,useNavigate } from 'react-router-dom';
import { Compass,Search,ChartNoAxesCombined,Bookmark,Clapperboard,ArrowUpRight,Globe2,ChevronDown,Plus,Wallet,Bell,Command,Sparkles,ArrowRight,ShieldCheck,UserRound,LogIn,X,Gift,ShoppingBag } from 'lucide-react';
import { Brand,LanguagePicker,Modal,Avatar } from './ui';
import { useI18n,languageName } from './i18n';
import { useApp } from './context';
import { isNativeApp } from './native';
import { COMPANY_NAME,CONTACT_EMAIL,CONTACT_HREF } from './company';
import {PageRecoveryNotice} from './components/PageRecovery';

export function Layout(){
  const{t,locale}=useI18n();const{user,ready,config,toast}=useApp();const location=useLocation();const navigate=useNavigate();const native=isNativeApp();const[language,setLanguage]=useState(false);const[notifications,setNotifications]=useState(false);const[search,setSearch]=useState('');const[mobileSearch,setMobileSearch]=useState(false);const searchRef=useRef<HTMLInputElement>(null);const searchToggleRef=useRef<HTMLButtonElement>(null);
  const publicNativeAuthPaths=['/auth','/terms','/privacy','/help'];
  const nativeAuthRequired=native&&ready&&!user&&!publicNativeAuthPaths.includes(location.pathname);
  const nativeOnAuthScreen=native&&!user;
  useEffect(()=>{window.scrollTo({top:0,behavior:'instant'});},[location.pathname]);
  useEffect(()=>{setMobileSearch(false);},[location.pathname,location.search]);
  useEffect(()=>{
    if(nativeAuthRequired){
      navigate('/auth',{replace:true});
    }
  },[nativeAuthRequired,navigate]);
  useEffect(()=>{
    if(!native)return;
    const onOAuthSuccess=(event:Event)=>{
      const detail=(event as CustomEvent<{next?:string;name?:string}>).detail||{};
      if(detail.name)toast(`${t('welcome')}, ${detail.name}`);
      navigate(detail.next||'/',{replace:true});
    };
    const onOAuthError=(event:Event)=>{
      const detail=(event as CustomEvent<{error?:string}>).detail||{};
      navigate(`/auth?error=${encodeURIComponent(detail.error||'google_failed')}`,{replace:true});
    };
    window.addEventListener('lingying:oauth-success',onOAuthSuccess);
    window.addEventListener('lingying:oauth-error',onOAuthError);
    return()=>{window.removeEventListener('lingying:oauth-success',onOAuthSuccess);window.removeEventListener('lingying:oauth-error',onOAuthError);};
  },[native,navigate,toast,t]);
  useEffect(()=>{
    if(!native)return;
    const appPlugin=(window as any).Capacitor?.Plugins?.App;
    if(!appPlugin?.addListener)return;
    let handle:any;
    void Promise.resolve(appPlugin.addListener('backButton',({canGoBack}:{canGoBack:boolean})=>{
      if(!user){
        if(location.pathname!=='/auth')navigate('/auth',{replace:true});
        else appPlugin.exitApp?.();
        return;
      }
      if(location.pathname!=='/'&&canGoBack)navigate(-1);
      else if(location.pathname!=='/')navigate('/',{replace:true});
      else appPlugin.exitApp?.();
    })).then(h=>{handle=h;});
    return()=>{handle?.remove?.();};
  },[native,user,location.pathname,navigate]);
  useEffect(()=>{if(!mobileSearch)return;const frame=requestAnimationFrame(()=>searchRef.current?.focus());return()=>cancelAnimationFrame(frame);},[mobileSearch]);
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key==='k'){e.preventDefault();setMobileSearch(true);searchRef.current?.focus();}else if(e.key==='Escape'&&mobileSearch){setMobileSearch(false);searchToggleRef.current?.focus();}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[mobileSearch]);
  const closeSearch=()=>{setMobileSearch(false);searchToggleRef.current?.focus();};
  const shopLabel=locale==='zh-TW'?'商店':locale==='zh-CN'?'商店':locale==='ja'?'ショップ':locale==='ko'?'스토어':'Shop';
  const nav=[
    {to:'/',iconSrc:'/images/nav-discover.png',label:'discover'},
    {to:'/browse',iconSrc:'/images/nav-explore.png',label:'explore'},
    {to:'/rankings',iconSrc:'/images/nav-rankings.png',label:'rankings'},
    {to:'/library',iconSrc:'/images/nav-mylist.png',label:'myList'},
  ] as const;
  return <div className={`app-shell ${native?'native-app':''} ${nativeOnAuthScreen?'native-auth-gate':''} ${location.pathname.startsWith('/watch/')?'watch-layout':''}`}>
    <aside className="sidebar"><Brand/><span className="sidebar-label">{t('discover')}</span><nav>{nav.map(({to,iconSrc,label})=><NavLink key={to} to={to} end={to==='/'}><img className="nav-custom-icon" src={iconSrc} alt="" width={24} height={24}/><span>{t(label)}</span>{label==='discover'&&<span className="nav-dot"/>}</NavLink>)}<NavLink to="/shop"><img className="nav-custom-icon" src="/images/nav-shop.png" alt="" width={24} height={24}/><span>{shopLabel}</span></NavLink></nav>
      <NavLink className="lucky-nav-link" to="/lucky-draw"><img className="nav-custom-icon" src="/images/nav-lucky.png" alt="" width={24} height={24}/><span>{t('luckyTitle')}</span><span className="lucky-nav-star">✦</span></NavLink><div className="sidebar-creator"><div className="creator-orbit"><Clapperboard size={23}/><Sparkles size={11}/></div><h3>{t('creatorTitle')}</h3><p>{t('creatorSubtitle')}</p><Link to="/studio">{t('startCreating')}<ArrowUpRight size={15}/></Link></div>
      <div className="sidebar-bottom"><NavLink to="/wallet"><img className="nav-custom-icon nav-custom-icon-sm" src="/images/nav-wallet.png" alt="" width={22} height={22}/>{t('wallet')}</NavLink>{user?.role==='admin'&&<NavLink to="/admin"><ShieldCheck size={18}/>{t('admin')}</NavLink>}<button onClick={()=>setLanguage(true)}><Globe2 size={18}/><span>{languageName(locale)}</span><ChevronDown size={14}/></button><span className="sidebar-copyright">© {new Date().getFullYear()} {COMPANY_NAME}</span></div>
    </aside>
    <div className="main-shell">{(config.sandbox||config.paymentsMode==='stripe'&&config.paymentsTestMode)&&<aside className="sandbox-notice" role="note"><ShieldCheck size={20} aria-hidden="true"/><strong className="sandbox-badge">{config.sandbox?'LingYing Test':`Stripe · ${t('testPayment')}`}</strong><span>{t(config.sandbox?'sandboxNotice':'stripeTestPaymentBody')}</span></aside>}<header className="topbar"><div className="mobile-brand"><Brand small/></div><form id="site-search" role="search" className={`top-search${mobileSearch?' is-open':''}`} onSubmit={e=>{e.preventDefault();setMobileSearch(false);searchRef.current?.blur();navigate(search.trim()?`/browse?q=${encodeURIComponent(search.trim())}`:'/browse');}}><Search size={18} aria-hidden="true"/><input ref={searchRef} type="search" enterKeyHint="search" maxLength={120} value={search} onChange={e=>setSearch(e.target.value)} placeholder={t('search')} aria-label={t('search')}/><kbd><Command size={11}/> K</kbd><button className="mobile-search-submit icon-button" type="submit" aria-label={t('search')}><ArrowRight size={19}/></button><button className="mobile-search-close icon-button" type="button" onClick={closeSearch} aria-label={t('close')}><X size={19}/></button></form><div className="top-actions">{!nativeOnAuthScreen&&<button ref={searchToggleRef} className="mobile-search-toggle icon-button" onClick={()=>setMobileSearch(value=>!value)} aria-label={t('search')} aria-controls="site-search" aria-expanded={mobileSearch}><Search size={20}/></button>}<button className="header-language" onClick={()=>{setMobileSearch(false);setLanguage(true);}} aria-label={t('language')}><Globe2 size={17}/><span>{locale==='en'?'EN':locale==='zh-TW'?'繁':locale==='zh-CN'?'简':locale.toUpperCase().slice(0,2)}</span><ChevronDown size={12}/></button><Link to="/lucky-draw" className="icon-button lucky-header-link" aria-label={t('luckyTitle')} title={t('luckyTitle')}><Gift size={20}/></Link>{!nativeOnAuthScreen&&<button className="icon-button notification-button" onClick={()=>user?.role==='admin'&&user.max_episode_seconds===null?navigate('/admin?tab=drive-imports'):setNotifications(true)} aria-label={t('notifications')}><Bell size={19}/>{!!user?.drive_import_unread&&<span className="drive-unread-badge">{Math.min(user.drive_import_unread,99)}</span>}</button>}<span className="header-divider"/><Link className="creator-top-link" to="/studio"><Plus size={17}/><span>{t('studio')}</span></Link>{user?<Link className="avatar-link" to="/account" aria-label={t('account')}><Avatar name={user.name} size="small"/></Link>:!native&&<Link to="/auth" className="button small primary header-sign-in" aria-label={t('signIn')}><LogIn className="header-auth-icon" size={19} aria-hidden="true"/><span className="header-auth-label">{t('signIn')}</span></Link>}</div></header>
      <PageRecoveryNotice/><main className="main-content" id="main-content">{native&&!ready?null:nativeAuthRequired?null:<Outlet/>}</main>
      <footer className="footer"><div className="footer-brand"><Brand small/><span>{t('footer')}</span></div><nav><Link to="/lucky-draw">{t('luckyTitle')}</Link><Link to="/help">{t('help')}</Link><Link to="/terms">{t('terms')}</Link><Link to="/privacy">{t('privacy')}</Link><button onClick={()=>setLanguage(true)}><Globe2 size={14}/>{t('language')}</button></nav><div className="footer-company"><strong>{COMPANY_NAME}</strong><a href={CONTACT_HREF} dir="ltr">{CONTACT_EMAIL}</a></div><small>© {new Date().getFullYear()} {COMPANY_NAME}. {t('rights')}{config.demo&&<> · {t('sampleCatalogue')}</>}</small></footer>
    </div>{!nativeOnAuthScreen&&<nav className="mobile-nav"><NavLink to="/" end><img className="nav-custom-icon nav-custom-icon-tab" src="/images/nav-discover.png" alt="" width={26} height={26}/><span>{t('discover')}</span></NavLink><NavLink to="/browse"><img className="nav-custom-icon nav-custom-icon-tab" src="/images/nav-explore.png" alt="" width={26} height={26}/><span>{t('explore')}</span></NavLink><NavLink to="/shop"><img className="nav-custom-icon nav-custom-icon-tab" src="/images/nav-shop.png" alt="" width={26} height={26}/><span>{shopLabel}</span></NavLink><NavLink to="/library"><img className="nav-custom-icon nav-custom-icon-tab" src="/images/nav-mylist.png" alt="" width={26} height={26}/><span>{t('myList')}</span></NavLink><NavLink to="/account"><img className="nav-custom-icon nav-custom-icon-tab" src="/images/nav-account.png" alt="" width={26} height={26}/><span>{t('account')}</span></NavLink></nav>}
    <LanguagePicker open={language} onClose={()=>setLanguage(false)}/><Modal open={notifications} onClose={()=>setNotifications(false)} title={t('notifications')}><div className="empty-state compact"><Bell size={28}/><h3>{t('noNotifications')}</h3></div></Modal>
  </div>;
}
