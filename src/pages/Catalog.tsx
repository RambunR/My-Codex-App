import {seriesTitleClass} from '../series-title';
import { useEffect,useState } from 'react';
import { Link,useNavigate,useParams,useSearchParams } from 'react-router-dom';
import { Play,ArrowUpRight,ArrowRight,Plus,Check,Sparkles,Globe2,Clapperboard,Film,Bookmark,LockKeyhole,LockOpen,Share2,SlidersHorizontal,Search,Flame,Clock3,ArrowDownUp,Heart,Eye,Tags,Coins,Flag,Crown } from 'lucide-react';
import { useApi,post,api,ApiError } from '../api';
import { isIOSApp, isNativeApp, openExternalUrl } from '../native';
import {useSearchMetadata,searchSeriesFromPublic,searchClientOrigin} from '../useSearchMetadata';
import {staticSearchDocument,seriesSearchDocument,missingSearchDocument} from '../../shared/search-discovery';
import { useApp } from '../context';
import { useI18n,type Key } from '../i18n';
import {spokenLanguageName,spokenLanguageOptions} from '../spoken-language-locales';
import { PageTitle,SeriesCard,SectionHeading,Loading,ErrorState,Empty,AuthGate,Avatar,BackLink,SeriesEngagement,engagementCount } from '../ui';
import { type Series,type Episode,type HistorySeries,usd } from '../../shared/config';
import { preferUnfinishedSeries,selectHeroPromotions,summarizeWatchHistory } from '../../shared/home-promotions';
import { STANDARD_GENRES,STORY_THEMES,SERIES_FORMATS,CREATION_TYPES } from '../../shared/taxonomy';
import {CoverArtwork,CoverThumbnail,coverFrameStyle,CoverWatermark} from '../components/CoverArtwork';
import {SuggestedHero} from '../components/SuggestedHero';
import {SeriesUnlockDialog} from '../components/SeriesUnlockDialog';
import {SeriesComments} from '../components/SeriesComments';
import {ReportModal} from '../components/ReportModal';
import {SERIES_ACCESS_FILTERS} from '../../shared/catalog-access';
import {InlineSubtitleMetadata,SubtitleMetadata} from '../components/SubtitleMetadata';
import '../catalog-mobile.css';
import '../taxonomy-discovery.css';
import '../home-hero.css';
import '../series-detail-layout.css';
import '../admin-improvements.css';

const formatClock=(seconds:number)=>{const s=Math.max(0,Math.floor(seconds));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;};

const genreKey=(id:string)=>`genre_${id}` as Key;
const themeKey=(id:string)=>`theme_${id}` as Key;
const formatKey=(id:string)=>`format_${id}` as Key;
const accessKeys={ 'all-free':'accessAllFree', 'all-paid':'accessAllPaid', 'free-then-paid':'accessFreeThenPaid' } as const;
const visibleGenres=(series:Series)=>series.genres.filter(genre=>genre!=='animation'||!series.format);
const taxonomyLink=(axis:string,value:string)=>`/browse?${new URLSearchParams({[axis]:value})}`;

export function Home(){
  const{t,locale}=useI18n();const{user}=useApp();const{data,loading,error,refresh}=useApi<{series:Series[]}>('/api/series');
  const[genre,setGenre]=useState('all');const all=data?.series||[];
  useSearchMetadata(staticSearchDocument('/',searchClientOrigin(),all.map(searchSeriesFromPublic)));
  const featured=useApi<{series:Series[]}>('/api/series?featured=true');
  const history=useApi<{history:HistorySeries[]}>(user?'/api/history':undefined);
  const { finishedIds, inProgressIds, inProgressHistory } = summarizeWatchHistory(history.data?.history||[]);
  const highlights=(featured.data?.series??all).filter(series=>series.featured===1&&series.episode_count>0);
  const heroPromo=selectHeroPromotions(highlights,all,finishedIds);
  const heroAvailable=heroPromo.suggestions.length>0||Boolean(heroPromo.fallback);
  const historyLoading=Boolean(user&&history.loading&&!history.data&&!history.error);
  const heroLoading=(featured.loading&&!featured.data)||(loading&&!heroAvailable)||historyLoading;
  const heroError=error??featured.error;
  const filtered=all.filter(s=>genre==='all'||(genre==='ai'?s.creation_type!=='human':genre==='animation'?s.format==='animation'||s.format==='anime-donghua'||s.format==='motion-comic'||s.genres.includes('animation'):s.genres.includes(genre)));
  const promotedFiltered=preferUnfinishedSeries(filtered,finishedIds);
  const mobileSub=useApi<{month?:string;included_count:number;series:Series[]}>('/api/mobile-subscription');
  const mobileExclusiveSeries=preferUnfinishedSeries(mobileSub.data?.series||[],finishedIds).slice(0,20);
  const mobileSectionTitle=locale==='zh-TW'?'本月手機會員專屬免費短劇':locale==='zh-CN'?'本月手机会员专属免费短剧':locale==='ja'?'今月のモバイル会員限定・無料ドラマ':locale==='ko'?'이달의 모바일 구독 전용 무료 드라마':"This Month's Free Mobile-Exclusive Dramas";
  const mobileSectionDesc=locale==='zh-TW'?'每月精選 20 部免費短劇，僅限手機 App 月費會員（HK$88/月）免費觀看':locale==='zh-CN'?'每月精选 20 部免费短剧，仅限手机 App 月费会员（HK$88/月）免费观看':locale==='ja'?'モバイルパス（月額HK$88）会員限定の今月の無料対象作品':locale==='ko'?'모바일 패스(월 HK$88) 앱 구독 회원 전용 이달의 무료 드라마':'Curated monthly lineup free exclusively in the mobile app for HK$88/mo subscribers';
  const creatorPassEyebrow=locale==='zh-TW'?'創作者通行證':locale==='zh-CN'?'创作者通行证':locale==='ja'?'クリエイターパス':locale==='ko'?'크리에이터 패스':'CREATOR PASS';
  const creatorPassTitle=locale==='zh-TW'?'創作者通行證 · 上傳您的原創短劇':locale==='zh-CN'?'创作者通行证 · 上传您的原创短剧':locale==='ja'?'クリエイターパス · 短編ドラマを配信':locale==='ko'?'크리에이터 패스 · 숏드라마 업로드':'Creator Pass · Upload Your Short Drama';
  const creatorPassWebDesc=locale==='zh-TW'?'開通創作者通行證，上傳您的原創豎屏短劇作品並享有 70% 收益分潤':locale==='zh-CN'?'开通创作者通行证，上传您的原创竖屏短剧作品并享有 70% 收益分润':locale==='ja'?'クリエイターパスを有効化してオリジナル縦型短編ドラマを配信し、売上の 70% を獲得しよう':locale==='ko'?'크리에이터 패스를 활성화하고 오리지널 숏드라마를 업로드해 수익의 70%를 받으세요':'Open Creator Studio to activate Creator Pass, upload your short dramas & earn 70%';
  const creatorPassNativeDesc=locale==='zh-TW'?'前往官方網站 lingyingdrama.com 開通創作者通行證，上傳短劇並賺取 70% 收益分潤':locale==='zh-CN'?'前往官方网站 lingyingdrama.com 开通创作者通行证，上传短剧并赚取 70% 收益分润':locale==='ja'?'lingyingdrama.com にアクセスしてクリエイターパスを有効化し、作品をアップロードしよう':'Go to lingyingdrama.com on the web to activate Creator Pass, upload your short dramas & earn 70%';
  const creatorPassCta=locale==='zh-TW'?'前往開通':locale==='zh-CN'?'立即开通':locale==='ja'?'今すぐ開始':locale==='ko'?'시작하기':t('startCreating');
  return <div className="page catalog-page home-page">
    {!isNativeApp()&&(
      <Link to="/studio" className="creator-pass-home-banner creator-pass-web-banner">
        <img className="creator-pass-banner-bg" src="/images/creator-pass-banner.jpg" alt="" aria-hidden="true"/>
        <span className="creator-pass-banner-scrim" aria-hidden="true"/>
        <span className="creator-pass-home-icon"><img src="/images/creator-pass-icon.png?v=2" alt="" width={52} height={52}/></span>
        <div className="creator-pass-home-copy">
          <span className="creator-pass-home-eyebrow"><Sparkles size={12} aria-hidden="true"/>{creatorPassEyebrow}</span>
          <strong>{creatorPassTitle}</strong>
          <small>{creatorPassWebDesc}</small>
        </div>
        <span className="creator-pass-home-cta">{creatorPassCta}<ArrowUpRight size={16} aria-hidden="true"/></span>
      </Link>
    )}
    <div className="home-heading"><div><span className="eyebrow"><span className="tiny-dot"/>{t('heroEyebrow')}</span><h1>{t('heroTitle').replace('\n',' ')}</h1></div><span className="home-heading-note"><Globe2 size={15}/>{t('worldTitle')}</span></div>
    {heroLoading?<div className="hero hero-bounded skeleton"/>:heroAvailable?<SuggestedHero suggestions={heroPromo.suggestions} fallback={heroPromo.fallback} continueIds={inProgressIds}/>:heroError?<ErrorState error={heroError} retry={()=>{refresh();featured.refresh();}}/>:<Empty title={t('noResults')} action={<Link to="/studio" className="button primary">{t('startCreating')}</Link>}/>}
    <div className="genre-bar" role="group" aria-label={t('genre')}>{['all','romance','romantic-comedy','fantasy','thriller','drama','comedy','sci-fi','animation','ai'].map(g=><button key={g} className={genre===g?'active':''} aria-pressed={genre===g} onClick={()=>setGenre(g)}>{g==='ai'&&<Sparkles size={14}/>} {t(g==='ai'?'aiStories':g==='all'?'all':g==='animation'?formatKey(g):genreKey(g))}</button>)}<Link to="/browse" className="genre-more" aria-label={t('allGenres')}><SlidersHorizontal size={17}/></Link></div>
    {isNativeApp()&&!isIOSApp()&&(
      <button type="button" className="creator-pass-home-banner" onClick={()=>void openExternalUrl('https://lingyingdrama.com/studio')}>
        <img className="creator-pass-banner-bg" src="/images/creator-pass-banner.jpg" alt="" aria-hidden="true"/>
        <span className="creator-pass-banner-scrim" aria-hidden="true"/>
        <span className="creator-pass-home-icon"><img src="/images/creator-pass-icon.png?v=2" alt="" width={42} height={42}/></span>
        <div className="creator-pass-home-copy">
          <strong>{creatorPassTitle}</strong>
          <small>{creatorPassNativeDesc}</small>
        </div>
        <ArrowUpRight className="creator-pass-home-arrow" size={17} aria-hidden="true"/>
      </button>
    )}
    {isIOSApp()&&Boolean(user?.dramio_pass?.active||user?.publisher_active)&&(
      <Link to="/studio" className="creator-pass-home-banner">
        <img className="creator-pass-banner-bg" src="/images/creator-pass-banner.jpg" alt="" aria-hidden="true"/>
        <span className="creator-pass-banner-scrim" aria-hidden="true"/>
        <span className="creator-pass-home-icon"><img src="/images/creator-pass-icon.png?v=2" alt="" width={42} height={42}/></span>
        <div className="creator-pass-home-copy">
          <strong>{creatorPassTitle}</strong>
          <small>{creatorPassWebDesc}</small>
        </div>
        <ArrowRight className="creator-pass-home-arrow" size={17} aria-hidden="true"/>
      </Link>
    )}
    {isNativeApp()&&<Link to="/shop" className="mobile-pass-home-banner">
      <span className="mobile-pass-home-icon"><img src="/images/mobile-pass-icon.png?v=2" alt="" width={44} height={44}/></span>
      <div>
        <strong>{locale==='zh-TW'?'手機月費通行證 · HK$88 / 月':locale==='zh-CN'?'手机月费通行证 · HK$88 / 月':locale==='ja'?'モバイルパス · HK$88 / 月':locale==='ko'?'모바일 패스 · HK$88 / 월':'Mobile Pass · HK$88 / month'}</strong>
        <small>{user?.mobile_subscription?.active?(locale==='zh-TW'?'會員生效中 · 前往商店查看點數與專屬片單':locale==='zh-CN'?'会员生效中 · 前往商店查看点数与专属片单':'Pass Active · Open Shop for wallet & exclusive dramas'):(locale==='zh-TW'?'本月專屬免費短劇，僅限手機 App 會員觀看 · 前往商店':locale==='zh-CN'?'本月专属免费短剧，仅限手机 App 会员观看 · 前往商店':'Watch this month’s curated dramas freely in the mobile app · Open Shop')}</small>
      </div>
      <ArrowRight size={17} aria-hidden="true"/>
    </Link>}
    {inProgressHistory.length?<section className="catalog-section"><SectionHeading title={t('continueWatching')} link="/library?tab=history"/><div className="continue-grid">{inProgressHistory.slice(0,6).map(s=><Link key={s.id} to={`/watch/${s.id}/${s.episode_id}`} className="continue-card"><CoverThumbnail src={s.cover} alt={s.title} loading="lazy"/><div><small>{t('episode')} {s.episode_number} · {formatClock(s.seconds)} / {formatClock(s.duration)}</small><h3 className={seriesTitleClass(s.language)}>{s.title}</h3><div className="progress-line"><span style={{width:`${Math.min(100,s.duration>0?s.seconds/s.duration*100:0)}%`}}/></div></div><span className="continue-play"><Play size={17} fill="currentColor"/></span></Link>)}</div></section>:null}
    <section className="catalog-section mobile-exclusive-section">
      <SectionHeading title={mobileSectionTitle} description={mobileSectionDesc} link="/mobile-pass">
        <span className="section-tag mobile-exclusive-tag"><Crown size={13}/>{mobileSub.data?.month||new Date().toISOString().slice(0,7)} · {mobileExclusiveSeries.length} / 20</span>
      </SectionHeading>
      {mobileExclusiveSeries.length>0?(
        <div className="poster-grid">{mobileExclusiveSeries.map(s=><SeriesCard series={s} key={s.id}/>)}</div>
      ):(
        <div className="panel mobile-exclusive-empty">
          <p className="muted">{locale==='zh-TW'?'本月手機會員專屬免費片單即將更新，敬請期待！':locale==='zh-CN'?'本月手机会员专属免费片单即将更新，敬请期待！':'This month’s curated mobile-exclusive free dramas are being updated by our editors.'}</p>
          <Link to="/mobile-pass" className="button secondary small"><Crown size={14}/>{locale==='zh-TW'?'了解手機月費通行證（HK$88/月）':locale==='zh-CN'?'了解手机月费通行证（HK$88/月）':'View Mobile Pass (HK$88/mo)'}</Link>
        </div>
      )}
    </section>
    <section className="catalog-section"><SectionHeading title={t('trending')} link="/browse?sort=popular"><span className="section-tag"><Flame size={13}/>{t('justAdded')}</span></SectionHeading>{loading?<div className="poster-grid">{Array.from({length:6},(_,i)=><div className="poster skeleton" key={i}/>)}</div>:promotedFiltered.length?<div className="poster-grid">{promotedFiltered.slice(0,6).map((s,i)=><SeriesCard series={s} key={s.id} rank={i+1}/>)}</div>:<Empty title={t('noResults')} action={<button className="button secondary" onClick={()=>setGenre('all')}>{t('clearFilters')}</button>}/>}</section>
    <section className="story-banner"><div className="story-banner-symbol"><Clapperboard size={27}/><Sparkles size={18}/></div><div><span className="eyebrow">{t('aiStories')} & {t('originals')}</span><h2>{t('aiWelcome')}</h2><p>{t('aiWelcomeBody')}</p></div><Link to="/studio" className="button secondary">{t('startCreating')}<ArrowUpRight size={16}/></Link></section>
    <section className="catalog-section"><SectionHeading title={t('newReleases')} link="/browse?sort=new"/>{promotedFiltered.length>0&&<div className="poster-grid">{[...promotedFiltered].sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(promotedFiltered.length>6?6:0,promotedFiltered.length>6?12:6).map(s=><SeriesCard series={s} key={s.id}/>)}</div>}</section>
    <div className="world-banner"><span className="world-globe">✳</span><div><span className="eyebrow">EN · 繁 · 简 · 日本語 · 한국어 · हिन्दी · +15</span><h2>{t('worldTitle')}<span>.</span></h2><p>{t('worldBody')}</p></div><Link to="/browse" className="round-arrow" aria-label={t('explore')}><ArrowUpRight size={25}/></Link></div>
  </div>;
}
export function Browse(){
  const{t,locale}=useI18n();const[params,setParams]=useSearchParams();const[q,setQ]=useState(params.get('q')||'');const[filtersOpen,setFiltersOpen]=useState(false);const query=new URLSearchParams(params);query.delete('tab');
  const{data,loading,error,refresh}=useApi<{series:Series[]}>(`/api/series?${query.toString()}`);
  useSearchMetadata(staticSearchDocument('/browse',searchClientOrigin(),(data?.series||[]).map(searchSeriesFromPublic)));
  const activeFilterCount=['language','genre','theme','format','creation','access'].filter(key=>!!params.get(key)).length;
  const filter=(key:string,value:string)=>{
    // BrowserRouter writes history before its deferred render. Read the latest
    // URL so a quick second selection retains the first pending filter change.
    const next=new URLSearchParams(window.location.search);if(value)next.set(key,value);else next.delete(key);setParams(next);
  };
  useEffect(()=>setQ(params.get('q')||''),[params.get('q')]);
  return <div className="page catalog-page browse-page"><PageTitle eyebrow={t('worldTitle')} title={t('searchTitle')} description={t('heroSubtitle')}/><div className={`browse-controls${filtersOpen?' filters-open':''}`}><div className="browse-search-row"><form className="search-field browse-search" onSubmit={e=>{e.preventDefault();filter('q',q);}}><Search size={18}/><input type="search" enterKeyHint="search" maxLength={120} value={q} onChange={e=>setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')}/><button className="icon-button" type="submit" aria-label={t('explore')}><ArrowRight size={17}/></button></form><button type="button" className={`browse-filter-toggle${filtersOpen||activeFilterCount>0?' is-active':''}`} aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(v=>!v)}><SlidersHorizontal size={16}/>{activeFilterCount>0&&<span className="browse-filter-count">{activeFilterCount}</span>}</button></div><label className="filter-select"><Globe2 size={16}/><select value={params.get('language')||''} onChange={e=>filter('language',e.target.value)} aria-label={t('spokenLanguage')}><option value="">{t('allLanguages')}</option>{spokenLanguageOptions(locale,params.get('language')||undefined).map(language=><option key={language.code} value={language.code}>{language.label}</option>)}</select></label><label className="filter-select"><Film size={16}/><select value={params.get('genre')||''} onChange={e=>filter('genre',e.target.value)} aria-label={t('genre')}><option value="">{t('allGenres')}</option>{STANDARD_GENRES.map(g=><option key={g} value={g}>{t(genreKey(g))}</option>)}{params.get('genre')==='animation'&&<option value="animation">{t(formatKey('animation'))}</option>}</select></label><label className="filter-select"><Tags size={16}/><select value={params.get('theme')||''} onChange={e=>filter('theme',e.target.value)} aria-label={t('taxonomyStoryThemes' as Key)}><option value="">{t('taxonomyAllThemes' as Key)}</option>{STORY_THEMES.map(theme=><option key={theme} value={theme}>{t(themeKey(theme))}</option>)}</select></label><label className="filter-select"><Clapperboard size={16}/><select value={params.get('format')||''} onChange={e=>filter('format',e.target.value)} aria-label={t('taxonomyFormat' as Key)}><option value="">{t('taxonomyAllFormats' as Key)}</option>{SERIES_FORMATS.map(format=><option key={format} value={format}>{t(formatKey(format))}</option>)}</select></label><label className="filter-select"><Sparkles size={16}/><select value={params.get('creation')||''} onChange={e=>filter('creation',e.target.value)} aria-label={t('creationType')}><option value="">{t('creationType')}</option>{CREATION_TYPES.map(c=><option key={c} value={c}>{t(c as Key)}</option>)}</select></label><label className="filter-select"><Coins size={16}/><select value={params.get('access')||''} onChange={e=>filter('access',e.target.value)} aria-label={t('accessType')}><option value="">{t('accessType')}</option>{SERIES_ACCESS_FILTERS.map(access=><option key={access} value={access}>{t(accessKeys[access])}</option>)}</select></label></div><div className="results-toolbar"><span role="status">{loading?t('loading'):<>{data?.series.length||0} {t('originals')}</>}</span><label><ArrowDownUp size={14}/><select aria-label={t('sortBy')} value={params.get('sort')||'popular'} onChange={e=>filter('sort',e.target.value)}><option value="popular">{t('popular')}</option><option value="new">{t('newest')}</option><option value="saved">{t('favourites')}</option></select></label>{params.size>0&&<button onClick={()=>setParams({})}>{t('clearFilters')}</button>}</div>{loading?<Loading/>:error?<ErrorState error={error} retry={refresh}/>:data?.series.length?<div className="poster-grid browse-grid">{data.series.map(s=><SeriesCard series={s} key={s.id}/>)}</div>:<Empty title={t('noResults')} body={t('noResultsBody')} icon="search" action={<button className="button secondary" onClick={()=>setParams({})}>{t('clearFilters')}</button>}/>}</div>;
}
export function Rankings(){
  const{t,locale}=useI18n();const{data,loading,error,refresh}=useApi<{series:Series[]}>('/api/series?sort=popular');
  useSearchMetadata(staticSearchDocument('/rankings',searchClientOrigin(),(data?.series||[]).map(searchSeriesFromPublic)));
  return <div className="page catalog-page rankings-page"><PageTitle eyebrow={t('originals')} title={t('rankings')} description={t('heroSubtitle')}/>{loading?<Loading/>:error?<ErrorState error={error} retry={refresh}/>:<div className="ranking-list">{data?.series.slice(0,10).map((s,i)=><Link to={`/series/${s.id}`} className="ranking-row" key={s.id}><span className={`ranking-position ${i<3?'top-three':''}`}>{String(i+1).padStart(2,'0')}</span><CoverThumbnail src={s.cover} alt={s.title} loading="lazy"/><div className="ranking-text"><span className="eyebrow">{t(genreKey(s.genres[0]))} · {spokenLanguageName(s.language,locale)}</span><h2 className={seriesTitleClass(s.language)}>{s.title}</h2><p>{s.description}</p><span>{s.episode_count} {t('episodes')} · {s.free_episode_count??s.free_episodes} {t('freeEpisodes')}</span><SeriesEngagement series={s} compact/></div><span className="round-arrow"><Play size={18} fill="currentColor"/></span></Link>)}</div>}</div>;
}
export function SeriesDetail(){
  const{id}=useParams();const encodedId=id?encodeURIComponent(id):'';const{t,locale}=useI18n();const{user,toast}=useApp();const navigate=useNavigate();const{data,loading,error,refresh,setData}=useApi<{series:Series;episodes:Episode[]}>(encodedId?`/api/series/${encodedId}`:undefined);const[busy,setBusy]=useState(false);const[liking,setLiking]=useState(false);
  const[params,setParams]=useSearchParams();const[unlockSeries,setUnlockSeries]=useState<string|null>(null);const[reportOpen,setReportOpen]=useState(false);
  useEffect(()=>{setUnlockSeries(null);setReportOpen(false);},[id,user?.id]);
  useEffect(()=>{
    if(!user||!id||params.get('unlock')!=='all')return;
    setUnlockSeries(id);const next=new URLSearchParams(params);next.delete('unlock');setParams(next,{replace:true});
  },[id,user?.id,params,setParams]);
  useSearchMetadata(error instanceof ApiError&&error.status===404?missingSearchDocument('/series/'+encodeURIComponent(id||''),searchClientOrigin()):data&&data.series.id===id?data.series.status==='published'&&data.series.episode_count>0?seriesSearchDocument(searchSeriesFromPublic(data.series),searchClientOrigin()):{...staticSearchDocument('/auth',searchClientOrigin()),canonical:searchClientOrigin()+'/series/'+encodeURIComponent(id||'')}:undefined);
  const related=useApi<{series:Series[]}>(data?`/api/series?genre=${data.series.genres[0]}`:undefined);
  if(loading)return <Loading/>;if(error)return <ErrorState error={error} retry={refresh}/>;if(data&&data.series.id!==id)return <Loading/>;if(!data)return null;const series=data.series;
  const paidEpisodes=data.episodes.filter(episode=>!episode.free);const remaining=paidEpisodes.filter(episode=>!episode.unlocked);const remainingPrice=remaining.length*series.price_cents*10000;
  const resumeEpisode=data.episodes.filter(episode=>(episode.progress_seconds||0)>0&&episode.progress_updated_at&&(episode.free||episode.unlocked)).sort((a,b)=>(b.progress_updated_at||'').localeCompare(a.progress_updated_at||''))[0];
  const primaryEpisode=resumeEpisode||data.episodes[0];
  const openUnlock=()=>{if(!user){navigate(`/auth?next=${encodeURIComponent(`/series/${series.id}?unlock=all`)}`);return;}setUnlockSeries(series.id);};
  const openReport=()=>{if(!user){navigate(`/auth?next=${encodeURIComponent(`/series/${encodeURIComponent(series.id)}`)}`);return;}setReportOpen(true);};
  const save=async()=>{if(!user){navigate(`/auth?next=${encodeURIComponent(`/series/${encodeURIComponent(series.id)}`)}`);return;}setBusy(true);try{const result=await post<{saved:boolean}>(`/api/series/${encodeURIComponent(series.id)}/save`);setData(current=>current&&current.series.id===series.id?{...current,series:{...current.series,saved:result.saved}}:current);}catch(e){toast((e as Error).message,true);}finally{setBusy(false);}};
  const like=async()=>{
    if(!user){navigate(`/auth?next=${encodeURIComponent(`/series/${encodeURIComponent(series.id)}`)}`);return;}
    if(liking)return;setLiking(true);
    try{
      const seriesPath=`/api/series/${encodeURIComponent(series.id)}`;
      const result=await api<{liked:boolean;likes:number}>(`${seriesPath}/like`,{method:'PUT',body:JSON.stringify({liked:!series.liked})});
      setData(current=>current&&current.series.id===series.id?{...current,series:{...current.series,liked:result.liked,likes:result.likes}}:current);
      try{const latest=await api<{series:Series;episodes:Episode[]}>(seriesPath);setData(current=>current&&current.series.id===series.id?latest:current);}catch{}
    }catch(error){toast((error as Error).message,true);}finally{setLiking(false);}
  };
  const share=async()=>{
    const link=new URL(`/series/${encodeURIComponent(series.id)}`,window.location.origin).href;
    const genre=t(genreKey(series.genres[0]||'drama'));
    const message=`${link}\n\n${t('seriesSharePromo').replace('{genre}',genre)}`;
    if(navigator.share){try{await navigator.share({title:series.title,text:message});return;}catch(error){if((error as Error|undefined)?.name==='AbortError')return;}}
    try{await navigator.clipboard.writeText(message);toast(t('copied'));}catch{toast(message);}
  };
  return <div className="page catalog-page detail-page"><BackLink to="/browse"/><section className="series-detail-hero"><div className="detail-cover poster cover-artwork-frame" data-cover-aspect-ratio={series.cover_aspect_ratio||'2:3'} style={coverFrameStyle(series.cover_aspect_ratio)}><CoverArtwork src={series.cover} alt={series.title}/><CoverWatermark/>{series.demo===1&&<><div className="poster-shade"/><div className="poster-film-title"><span>LingYing SELECTS</span><strong className={seriesTitleClass(series.language,true)}>{series.title}</strong></div></>}</div><div className="detail-info"><div className="detail-genres">{visibleGenres(series).slice(0,1).map(g=><Link to={taxonomyLink('genre',g)} key={g}>{t(genreKey(g))}</Link>)}{series.format&&<Link className="format-tag" to={taxonomyLink('format',series.format)}>{t(formatKey(series.format))}</Link>}</div><h1 className={seriesTitleClass(series.language)}>{series.title}</h1><div className="detail-meta"><span role="group" aria-label={`${t('spokenLanguage')}: ${spokenLanguageName(series.language,locale)}`}><Globe2 size={15} aria-hidden="true"/>{spokenLanguageName(series.language,locale)}</span><InlineSubtitleMetadata languages={series.subtitle_languages}/><span><Clapperboard size={15}/>{series.episode_count} {t('episodes')}</span><span className="green-text">{data.episodes.filter(episode=>episode.free).length} {t('freeEpisodes')}</span></div><SeriesEngagement series={series}/><div className="detail-actions"><div className={`series-watch-actions${paidEpisodes.length?' has-series-unlock':''}`}><Link to={primaryEpisode?`/watch/${id}/${primaryEpisode.id}`:'#episodes'} className="button primary"><Play size={17} fill="currentColor"/>{resumeEpisode?t('continueEpisode').replace('{n}',String(resumeEpisode.number)):t('watchNow')}</Link>{paidEpisodes.length>0&&<button className="button secondary series-unlock-button" onClick={openUnlock} disabled={remaining.length===0}><LockKeyhole size={16} aria-hidden="true"/><span>{t(remaining.length?'seriesUnlockAll':'seriesUnlockAlready')}{remaining.length>0&&<small>{usd(remainingPrice)}</small>}</span></button>}{isNativeApp()&&series.mobile_subscription_free&&!user?.mobile_subscription?.active&&paidEpisodes.length>0&&<Link to="/mobile-pass" className="button secondary mobile-pass-cta"><Crown size={15} aria-hidden="true"/><span>{locale==='zh-TW'?'手機會員免費看 · HK$88/月':locale==='zh-CN'?'手机会员免费看 · HK$88/月':'Free with Mobile Pass · HK$88/mo'}</span></Link>}</div><button className="button secondary" onClick={save} disabled={busy}>{series.saved?<Check size={18}/>:<Plus size={18}/>} {t(series.saved?'saved':'save')}</button><button className={`button secondary series-like-button ${series.liked?'is-liked':''}`} onClick={like} disabled={liking} aria-pressed={!!series.liked} aria-label={t(series.liked?'likedSeries':'likeSeries')}><Heart size={18} fill={series.liked?'currentColor':'none'} aria-hidden="true"/>{t(series.liked?'likedSeries':'likeSeries')}<span>{engagementCount(series.likes,locale)}</span></button><button className="icon-button bordered" onClick={share} aria-label={t('share')}><Share2 size={18}/></button>{series.status==='published'&&<button className="icon-button bordered" onClick={openReport} aria-label={t('reportSeriesTitle')} title={t('reportAction')}><Flag size={17}/></button>}</div><p className="detail-description">{series.description}</p><dl className="series-classification" aria-label={t('seriesDetails')}>
      {visibleGenres(series).length>0&&<div><dt>{t('genres')}</dt><dd>{visibleGenres(series).map(g=><Link to={taxonomyLink('genre',g)} key={g}>{t(genreKey(g))}</Link>)}</dd></div>}
      {!!series.themes?.length&&<div><dt>{t('taxonomyStoryThemes' as Key)}</dt><dd>{series.themes.map(theme=><Link to={taxonomyLink('theme',theme)} key={theme}>{t(themeKey(theme))}</Link>)}</dd></div>}
      {series.format&&<div><dt>{t('taxonomyFormat' as Key)}</dt><dd><Link to={taxonomyLink('format',series.format)}>{t(formatKey(series.format))}</Link></dd></div>}
      <div><dt>{t('creationType')}</dt><dd><Link to={taxonomyLink('creation',series.creation_type)}>{series.creation_type!=='human'&&<Sparkles size={12} aria-hidden="true"/>}{t(series.creation_type)}</Link></dd></div>
      <SubtitleMetadata languages={series.subtitle_languages}/>
    </dl>{series.publisher_id?<Link className="creator-byline creator-profile-link" to={`/publishers/${encodeURIComponent(series.publisher_id)}`} aria-label={`${t('publisherViewProfile')}: ${series.creator_name}`}><Avatar name={series.creator_name} size="small"/><span>{t('by')} <strong>{series.creator_name}</strong></span></Link>:<div className="creator-byline"><Avatar name={series.creator_name} size="small"/><span>{t('by')} <strong>{series.creator_name}</strong></span></div>}</div></section>
    <section className="episodes-section" id="episodes"><SectionHeading title={t('episodes')}><span className="muted">{series.episode_count} {t('episodes')} · {usd(series.price_cents*10000)} / {t('episode')}</span></SectionHeading><div className="episode-grid">{data.episodes.map(e=><Link className={`episode-tile ${e.free||e.unlocked?'available':''}`} key={e.id} to={`/watch/${id}/${e.id}`}><span className="episode-tile-num">{String(e.number).padStart(2,'0')}</span><div><strong>{e.title}</strong><small>{Math.floor(e.duration/60)}:{String(Math.round(e.duration%60)).padStart(2,'0')} <i/> {e.free?t('free'):e.unlocked?t('watch'):usd(series.price_cents*10000)}</small><small className="episode-view-count" title={`${engagementCount(e.views,locale,false)} ${t('views')}`}><Eye size={11} aria-hidden="true"/>{engagementCount(e.views,locale)} {t('views')}</small></div>{e.free||e.unlocked?<Play size={17}/>:<LockKeyhole size={17}/>}</Link>)}</div>{!data.episodes.length&&<Empty title={t('noEpisodes')}/>}</section>
    {series.status==='published'&&data.episodes.length>0&&<SeriesComments seriesId={series.id}/>}
    {related.data&&related.data.series.filter(s=>s.id!==id).length>0&&<section className="catalog-section"><SectionHeading title={t('moreLikeThis')}/><div className="poster-grid">{related.data.series.filter(s=>s.id!==id).slice(0,6).map(s=><SeriesCard key={s.id} series={s}/>)}</div></section>}
    <SeriesUnlockDialog open={unlockSeries===series.id} onClose={()=>setUnlockSeries(null)} series={series} returnTo={`/series/${series.id}?unlock=all`} onUnlocked={()=>{setUnlockSeries(null);refresh();}}/>
    <ReportModal open={reportOpen} onClose={()=>setReportOpen(false)} targetType="series" seriesId={series.id} subjectLabel={series.title}/>
  </div>;
}
export function Library(){const{t}=useI18n();return <AuthGate><LibraryContent/></AuthGate>;}
function LibraryContent(){
  const{t}=useI18n();const[params,setParams]=useSearchParams();
  const tab=params.get('tab')==='history'?'history':params.get('tab')==='unlocked'?'unlocked':'saved';
  const savedApi=useApi<{series?:Series[]}>(tab==='saved'?'/api/series?saved=true':undefined);
  const unlockedApi=useApi<{series?:Series[]}>(tab==='saved'||tab==='unlocked'?'/api/series?unlocked=true':undefined);
  const historyApi=useApi<{history?:Series[]}>(tab==='history'?'/api/history':undefined);
  const savedItems=savedApi.data?.series||[];
  const unlockedItems=unlockedApi.data?.series||[];
  const historyItems=historyApi.data?.history||[];
  const savedIds=new Set(savedItems.map(s=>s.id));
  const extraUnlocked=unlockedItems.filter(s=>!savedIds.has(s.id));
  const loading=tab==='history'?historyApi.loading:tab==='unlocked'?unlockedApi.loading:(savedApi.loading&&unlockedApi.loading);
  const error=tab==='history'?historyApi.error:tab==='unlocked'?unlockedApi.error:(savedApi.error&&unlockedApi.error?savedApi.error:undefined);
  const refresh=()=>{if(tab==='history')historyApi.refresh();else if(tab==='unlocked')unlockedApi.refresh();else{savedApi.refresh();unlockedApi.refresh();}};
  const hasSavedTabItems=savedItems.length>0||extraUnlocked.length>0;
  return <div className="page catalog-page library-page"><PageTitle title={t('myList')} description={t('guestBody')}/><div className="tab-bar"><button className={tab==='saved'?'active':''} onClick={()=>setParams({})}><Bookmark size={16}/>{t('favourites')}</button><button className={tab==='unlocked'?'active':''} onClick={()=>setParams({tab:'unlocked'})}><LockOpen size={16}/>{t('unlockedSeries')}</button><button className={tab==='history'?'active':''} onClick={()=>setParams({tab:'history'})}><Clock3 size={16}/>{t('history')}</button></div>{loading?<Loading/>:error?<ErrorState error={error} retry={refresh}/>:tab==='history'?(historyItems.length?<div className="poster-grid browse-grid">{historyItems.map(s=><SeriesCard key={s.id} series={s}/>)}</div>:<Empty title={t('emptyHistory')} action={<Link to="/browse" className="button primary">{t('browseStories')}<ArrowRight size={17}/></Link>}/>):tab==='unlocked'?(unlockedItems.length?<div className="poster-grid browse-grid">{unlockedItems.map(s=><SeriesCard key={s.id} series={s}/>)}</div>:<Empty title={t('emptyUnlocked')} action={<Link to="/browse" className="button primary">{t('browseStories')}<ArrowRight size={17}/></Link>}/>):(hasSavedTabItems?<>{savedItems.length>0&&<div className="poster-grid browse-grid">{savedItems.map(s=><SeriesCard key={s.id} series={s}/>)}</div>}{extraUnlocked.length>0&&<section className="catalog-section"><SectionHeading title={t('unlockedSeries')} link="/library?tab=unlocked"/><div className="poster-grid browse-grid">{extraUnlocked.map(s=><SeriesCard key={s.id} series={s}/>)}</div></section>}</>:<Empty title={t('emptyList')} action={<Link to="/browse" className="button primary">{t('browseStories')}<ArrowRight size={17}/></Link>}/>)}</div>;
}
