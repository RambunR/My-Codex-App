import {seriesTitleClass} from '../series-title';
import {useCallback,useEffect,useRef,useState,type PointerEvent as ReactPointerEvent} from 'react';
import {Link} from 'react-router-dom';
import {Play,Plus,ChevronDown} from 'lucide-react';
import {type Series} from '../../shared/config';
import {useI18n,type Key} from '../i18n';
import {spokenLanguageName} from '../spoken-language-locales';
import {apiUrl} from '../api';
import {isNativeApp} from '../native';
import {CoverArtwork,CoverWatermark} from './CoverArtwork';

const DWELL_MS=8000,FADE_MS=280;
const OPENING_SUGGESTION_KEY='lingying-opening-suggestion';
type Phase='idle'|'out'|'in';

function openingSuggestion(suggestions:Series[]){
  if(suggestions.length<2)return suggestions[0]?.id??null;
  let previous:string|null=null;
  try{previous=sessionStorage.getItem(OPENING_SUGGESTION_KEY);}catch{}
  const index=suggestions.findIndex(series=>series.id===previous);
  return suggestions[index<0?Math.floor(Math.random()*suggestions.length):(index+1)%suggestions.length].id;
}

/** One active slide keeps links, artwork and metadata together. Rotation stops
 * while a visitor is reading or interacting, and never runs in reduced motion. */
export function SuggestedHero({suggestions,fallback,continueIds}:{suggestions:Series[];fallback?:Series;continueIds?:ReadonlySet<string>}){
  const{t,locale}=useI18n();
  const[openingId]=useState(()=>openingSuggestion(suggestions));
  const[activeId,setActiveId]=useState<string|null>(null),[phase,setPhase]=useState<Phase>('idle');
  const[pointerPaused,setPointerPaused]=useState(false),[hoverPaused,setHoverPaused]=useState(false),[focusPaused,setFocusPaused]=useState(false);
  const[dwellRevision,setDwellRevision]=useState(0);
  const[hidden,setHidden]=useState(()=>document.hidden);
  const heldPointers=useRef(new Set<number>());
  const[reducedMotion,setReducedMotion]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const hero=suggestions.find(series=>series.id===(activeId??openingId))||suggestions[0]||fallback;
  const index=Math.max(0,suggestions.findIndex(series=>series.id===hero?.id));
  const slideKey=suggestions.map(series=>series.id).join('|');
  const slidesRef=useRef(suggestions),activeRef=useRef(hero?.id);slidesRef.current=suggestions;activeRef.current=hero?.id;
  const swapTimer=useRef<ReturnType<typeof setTimeout>|null>(null),firstFrame=useRef<number|null>(null),secondFrame=useRef<number|null>(null);
  const synopsisRef=useRef<HTMLDivElement>(null),heroCopyRef=useRef<HTMLDivElement>(null);
  const[heroScroll,setHeroScroll]=useState({synopsisMore:false,copyOverflow:false});
  useEffect(()=>{
    if(openingId)try{sessionStorage.setItem(OPENING_SUGGESTION_KEY,openingId);}catch{}
  },[openingId]);
  const cancelTransition=useCallback(()=>{
    if(swapTimer.current!==null)clearTimeout(swapTimer.current);
    if(firstFrame.current!==null)cancelAnimationFrame(firstFrame.current);
    if(secondFrame.current!==null)cancelAnimationFrame(secondFrame.current);
    swapTimer.current=null;firstFrame.current=null;secondFrame.current=null;
  },[]);
  const settleTransition=useCallback(()=>{cancelTransition();setPhase('idle');},[cancelTransition]);
  const goTo=useCallback((nextIndex:number)=>{
    const slides=slidesRef.current;if(slides.length<2)return;
    const target=slides[(nextIndex%slides.length+slides.length)%slides.length];
    if(target.id===activeRef.current)return;
    cancelTransition();
    if(reducedMotion){setActiveId(target.id);setPhase('idle');return;}
    setPhase('out');
    swapTimer.current=setTimeout(()=>{
      swapTimer.current=null;
      if(!slidesRef.current.some(series=>series.id===target.id)){setPhase('idle');return;}
      setActiveId(target.id);setPhase('in');
      firstFrame.current=requestAnimationFrame(()=>{
        firstFrame.current=null;
        secondFrame.current=requestAnimationFrame(()=>{secondFrame.current=null;setPhase('idle');});
      });
    },FADE_MS);
  },[cancelTransition,reducedMotion]);
  useEffect(()=>cancelTransition,[cancelTransition]);
  useEffect(()=>{settleTransition();},[slideKey,settleTransition]);
  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)');
    const change=()=>{setReducedMotion(media.matches);settleTransition();};
    media.addEventListener('change',change);return()=>media.removeEventListener('change',change);
  },[settleTransition]);
  useEffect(()=>{
    const visibility=()=>{setHidden(document.hidden);if(document.hidden){heldPointers.current.clear();setPointerPaused(false);setHoverPaused(false);settleTransition();}};
    document.addEventListener('visibilitychange',visibility);return()=>document.removeEventListener('visibilitychange',visibility);
  },[settleTransition]);
  useEffect(()=>{
    const releasePointer=(event:PointerEvent)=>{if(heldPointers.current.delete(event.pointerId))setPointerPaused(heldPointers.current.size>0);};
    const clearHeld=()=>{if(heldPointers.current.size){heldPointers.current.clear();setPointerPaused(false);}};
    const loseFocus=()=>{heldPointers.current.clear();setPointerPaused(false);setHoverPaused(false);};
    window.addEventListener('pointerup',releasePointer);window.addEventListener('pointercancel',releasePointer);window.addEventListener('contextmenu',clearHeld);window.addEventListener('dragstart',clearHeld);window.addEventListener('blur',loseFocus);
    return()=>{window.removeEventListener('pointerup',releasePointer);window.removeEventListener('pointercancel',releasePointer);window.removeEventListener('contextmenu',clearHeld);window.removeEventListener('dragstart',clearHeld);window.removeEventListener('blur',loseFocus);};
  },[]);
  const rotating=suggestions.length>1&&!pointerPaused&&!hoverPaused&&!focusPaused&&!hidden&&!reducedMotion;
  useEffect(()=>{
    if(!rotating||phase!=='idle')return;
    const timer=setTimeout(()=>goTo(index+1),DWELL_MS);return()=>clearTimeout(timer);
  },[rotating,phase,hero?.id,index,slideKey,goTo,dwellRevision]);
  // Warm only the next artwork; the active image itself is remounted at a swap
  // so a slow connection cannot show the previous cover with the new title.
  useEffect(()=>{
    if(suggestions.length<2||!hero)return;
    const image=new Image();image.decoding='async';image.fetchPriority='low';image.src=apiUrl(suggestions[(index+1)%suggestions.length].cover);
  },[slideKey,hero?.id,index]);
  const measureHeroScroll=()=>{
    const synopsis=synopsisRef.current,copy=heroCopyRef.current;
    const next={synopsisMore:!!synopsis&&synopsis.scrollHeight>synopsis.clientHeight+synopsis.scrollTop+2,copyOverflow:!!copy&&copy.scrollHeight>copy.clientHeight+2};
    setHeroScroll(current=>current.synopsisMore===next.synopsisMore&&current.copyOverflow===next.copyOverflow?current:next);
  };
  const updatePointerPause=(event:ReactPointerEvent<HTMLElement>)=>{
    if(event.pointerType==='touch')return;
    const selector='a,button';
    let paused=event.target instanceof Element&&!!event.target.closest(selector);
    // Fading layers are inert, so hit testing targets the section instead of
    // its links. Preserve the link under an approaching pointer before a swap.
    if(!paused&&phase!=='idle')paused=Array.from(event.currentTarget.querySelectorAll(selector)).some(element=>{
      const box=element.getBoundingClientRect();return event.clientX>=box.left&&event.clientX<box.right&&event.clientY>=box.top&&event.clientY<box.bottom;
    });
    setHoverPaused(paused);if(paused)settleTransition();
  };
  const holdPointer=(event:ReactPointerEvent<HTMLElement>)=>{
    if(suggestions.length<2)return;
    const selectingSynopsis=event.target instanceof Element&&event.target.closest('.hero-synopsis');
    if(event.pointerType!=='touch'&&(!selectingSynopsis||event.button!==0))return;
    heldPointers.current.add(event.pointerId);
    setPointerPaused(true);
    settleTransition();
  };
  const restartDwell=()=>{
    if(suggestions.length<2||reducedMotion)return;
    settleTransition();
    setDwellRevision(revision=>revision+1);
  };
  useEffect(()=>{
    const synopsis=synopsisRef.current,copy=heroCopyRef.current;if(!synopsis||!copy)return;
    synopsis.scrollTop=0;copy.scrollTop=0;measureHeroScroll();
    const observer=new ResizeObserver(measureHeroScroll);observer.observe(synopsis);observer.observe(copy);
    return()=>observer.disconnect();
  },[hero?.id,hero?.title,hero?.description,locale]);
  if(!hero)return null;
  const suggested=suggestions.some(series=>series.id===hero.id);
  const isContinuing=Boolean(continueIds?.has(hero.id)||hero.watch_status==='in_progress');
  const primaryTo=isContinuing?`/series/${hero.id}`:(hero.first_episode_id?`/watch/${hero.id}/${hero.first_episode_id}`:`/series/${hero.id}`);
  const primaryLabel=t(isContinuing?'continueWatching':'watchNow');
  return <section className={`hero hero-bounded hero-${hero.genres[0]} ${hero.demo===1?'':'hero-user-artwork'}`} aria-label={hero.title} data-suggested-carousel={suggestions.length>1?'true':'false'} data-carousel-phase={phase} data-autoplay={rotating?'running':'paused'}
    onPointerMove={updatePointerPause}
    onPointerLeave={event=>{if(event.pointerType!=='touch')setHoverPaused(false);}}
    onPointerDownCapture={holdPointer}
    onWheelCapture={restartDwell}
    onFocusCapture={event=>{const keyboardFocus=event.target.matches(':focus-visible');setFocusPaused(keyboardFocus);if(keyboardFocus)settleTransition();}}
    onKeyDownCapture={()=>{setFocusPaused(true);settleTransition();}}
    onBlurCapture={event=>{if(!(event.relatedTarget instanceof Node)||!event.currentTarget.contains(event.relatedTarget))setFocusPaused(false);}}>
    <div className="hero-art cover-artwork-frame" inert={phase!=='idle'} aria-hidden={phase!=='idle'?true:undefined}><CoverArtwork key={hero.id} src={hero.cover} alt="" fetchPriority="high" decoding="async"/><CoverWatermark/></div>
    <div ref={heroCopyRef} className={`hero-copy${heroScroll.copyOverflow?' is-scrollable':''}`} tabIndex={heroScroll.copyOverflow?0:undefined} role="group" aria-label={t('aboutSeries')} inert={phase!=='idle'} aria-hidden={phase!=='idle'?true:undefined}>
      <div className="hero-story-meta"><div className="spotlight"><span/>{t(suggested?'suggestedByLingYing':'newReleases')}</div><div className="hero-pills"><span>{t(`genre_${hero.genres[0]}` as Key)}</span><i/><span>{spokenLanguageName(hero.language,locale)}</span><i/><span>{hero.episode_count} {t('episodes')}</span></div></div>
      <h2 className={seriesTitleClass(hero.language)}><Link to={`/series/${hero.id}`}>{hero.title}</Link></h2>
      <div className="hero-buttons"><Link className="button hero-play" data-hero-action={isContinuing?'continue':'watch'} to={primaryTo}><Play size={17} fill="currentColor"/>{primaryLabel}</Link><Link className="button hero-details" to={`/series/${hero.id}`}><Plus size={19}/>{t('aboutSeries')}</Link></div>
      <div className="hero-synopsis-wrap"><div ref={synopsisRef} className="hero-synopsis" tabIndex={0} role="region" aria-label={t('description')} onScroll={measureHeroScroll}><p>{hero.description}</p></div>{heroScroll.synopsisMore&&<span className="hero-synopsis-more" aria-hidden="true"><ChevronDown size={15}/></span>}</div>
      {hero.free_episodes>0&&!isNativeApp()&&<span className="hero-free"><span className="free-dot"/>{t('freeAccess')}</span>}
    </div>
  </section>;
}
