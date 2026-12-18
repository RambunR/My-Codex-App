import {forwardRef,useCallback,useEffect,useId,useRef,useState,type Key,type ReactNode,type Ref,type VideoHTMLAttributes} from 'react';
import {Maximize,Minimize} from 'lucide-react';
import {useI18n} from '../i18n';
import {useVideoFullscreen,type VideoFullscreenMode} from '../useVideoFullscreen';
import '../branded-video.css';
import '../media-save-controls.css';

interface BrandedVideoProps extends VideoHTMLAttributes<HTMLVideoElement>{
  wrapperClassName?:string;
  videoKey?:Key;
  overlay?:ReactNode;
  renderVideo?:boolean;
  containerRef?:Ref<HTMLDivElement>;
  fullscreenControls?:ReactNode;
  fullscreenControlsPinned?:boolean;
  fullscreenControlsFadeMs?:number;
  onFullscreenChange?:(mode:VideoFullscreenMode)=>void;
}

const DEFAULT_FULLSCREEN_CONTROLS_FADE_MS=2500;

function setRef<T>(ref:Ref<T>|undefined,value:T|null){if(typeof ref==='function')ref(value);else if(ref)ref.current=value;}

/** The original video and native controls stay intact. Fullscreen targets the
 * container so its decorative brand remains visible alongside the video. */
export const BrandedVideo=forwardRef<HTMLVideoElement,BrandedVideoProps>(function BrandedVideo({wrapperClassName='',videoKey,overlay,renderVideo=true,containerRef,fullscreenControls,fullscreenControlsPinned=false,fullscreenControlsFadeMs=DEFAULT_FULLSCREEN_CONTROLS_FADE_MS,onFullscreenChange,controlsList,onContextMenu,onDragStart,onPlaying,onPause,onEnded,onError,onEmptied,...props},ref){
  const{t}=useI18n();const root=useRef<HTMLDivElement>(null),video=useRef<HTMLVideoElement>(null);const statusId=useId();
  const assignContainer=useCallback((node:HTMLDivElement|null)=>{root.current=node;setRef(containerRef,node);},[containerRef]);
  const assignVideo=useCallback((node:HTMLVideoElement|null)=>{video.current=node;setRef(ref,node);},[ref]);
  const fullscreen=useVideoFullscreen(root,video,renderVideo,onFullscreenChange,videoKey);
  const[playing,setPlaying]=useState(false);
  const[controlsRevealed,setControlsRevealed]=useState(true);
  const[controlsFocused,setControlsFocused]=useState(false);
  const[revealTick,setRevealTick]=useState(0);
  const revealedByCurrentTap=useRef(false);

  // Sync playback state when media changes or fullscreen toggles.
  useEffect(()=>{
    const media=video.current;
    setControlsFocused(false);
    if(!renderVideo||!props.src||!media){setPlaying(false);return;}
    setPlaying(!media.paused&&!media.ended);
  },[renderVideo,props.src,videoKey,fullscreen.mode]);

  const canAutoHide=fullscreen.mode==='container'&&Boolean(fullscreenControls)&&renderVideo&&Boolean(props.src)&&!fullscreenControlsPinned&&playing;
  const controlsHidden=canAutoHide&&!controlsRevealed&&!controlsFocused;

  useEffect(()=>{
    if(!canAutoHide){setControlsRevealed(true);return;}
    if(!controlsRevealed||controlsFocused)return;
    const timer=window.setTimeout(()=>{setControlsRevealed(false);},Math.max(100,fullscreenControlsFadeMs));
    return()=>window.clearTimeout(timer);
  },[canAutoHide,controlsRevealed,controlsFocused,fullscreenControlsFadeMs,revealTick]);

  const revealControls=useCallback(()=>{
    if(fullscreen.mode!=='container'||!fullscreenControls)return;
    revealedByCurrentTap.current=controlsHidden;
    setControlsRevealed(true);
    setRevealTick(value=>value+1);
  },[fullscreen.mode,fullscreenControls,controlsHidden]);

  // Keep native fullscreen available, including if the container API is denied.
  const nativeControls=[...new Set(['nodownload',...(controlsList||'').split(/\s+/).filter(value=>value&&value!=='nofullscreen')])].join(' ');
  return <div className={`branded-video ${wrapperClassName}`} ref={assignContainer} data-fullscreen-mode={fullscreen.mode} onPointerDownCapture={revealControls}>
    {renderVideo&&<video {...props} key={videoKey} ref={assignVideo} controlsList={nativeControls} draggable={false} onPlaying={event=>{setPlaying(true);setControlsRevealed(true);setRevealTick(value=>value+1);onPlaying?.(event);}} onPause={event=>{setPlaying(false);setControlsRevealed(true);onPause?.(event);}} onEnded={event=>{setPlaying(false);setControlsRevealed(true);onEnded?.(event);}} onError={event=>{setPlaying(false);setControlsRevealed(true);onError?.(event);}} onEmptied={event=>{setPlaying(false);setControlsRevealed(true);onEmptied?.(event);}} onContextMenu={event=>{event.preventDefault();onContextMenu?.(event);}} onDragStart={event=>{event.preventDefault();onDragStart?.(event);}}/>}
    <img className="branded-video-icon" src="/icon-192.png?v=lingying-phoenix-05-v1" alt="" aria-hidden="true" draggable={false}/>
    {overlay}
    {fullscreen.mode==='container'&&fullscreenControls&&<div className={`branded-video-fullscreen-controls${controlsHidden?' is-faded':''}`} data-controls-visible={controlsHidden?'false':'true'} aria-hidden={controlsHidden?true:undefined} onClickCapture={event=>{if(revealedByCurrentTap.current){revealedByCurrentTap.current=false;event.preventDefault();event.stopPropagation();}}} onFocusCapture={event=>{const target=event.target as HTMLElement|null;const pinFocus=!!target&&(target.tagName==='SELECT'||target.matches(':focus-visible'));if(pinFocus)setControlsFocused(true);setControlsRevealed(true);setRevealTick(value=>value+1);}} onChangeCapture={event=>{const target=event.target as HTMLElement|null;if(target?.tagName==='SELECT'){target.blur();setControlsFocused(false);setRevealTick(value=>value+1);}}} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null)){setControlsFocused(false);setRevealTick(value=>value+1);}}}>{fullscreenControls}</div>}
    <button className="branded-video-fullscreen" type="button" onClick={fullscreen.toggle} disabled={fullscreen.busy||!fullscreen.supported} aria-label={t(fullscreen.mode==='none'?'videoEnterFullscreen':'videoExitFullscreen')} title={t(!fullscreen.supported?'watchFullscreenUnavailable':fullscreen.mode==='none'?'videoEnterFullscreen':'videoExitFullscreen')} aria-describedby={fullscreen.unavailable||!fullscreen.supported?statusId:undefined}>{fullscreen.mode==='none'?<Maximize size={18} aria-hidden="true"/>:<Minimize size={18} aria-hidden="true"/>}</button>
    {(fullscreen.unavailable||!fullscreen.supported)&&<span className="branded-video-fullscreen-status" id={statusId} role="status">{t('watchFullscreenUnavailable')}</span>}
  </div>;
});
