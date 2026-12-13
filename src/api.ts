import { useCallback, useEffect, useState, type SetStateAction } from 'react';
import { API_SITE_ORIGIN, PUBLIC_SITE_ORIGIN } from '../shared/site-origins';
import { clearNativeToken, getNativeToken, isNativeApp, setNativeToken } from './native';

function configuredOrigin(value:string|undefined,fallback:string){
  const url=new URL(value||fallback);
  const local=url.hostname==='localhost'||url.hostname==='127.0.0.1'||url.hostname==='[::1]';
  if(url.username||url.password||url.protocol!=='https:'&&!(url.protocol==='http:'&&local))throw new Error('API deployment origins must use HTTPS.');
  return url.origin;
}
// Vite values are public, trusted build configuration. They cannot be changed
// through query parameters, account preferences, or browser storage.
export const publicSiteOrigin=configuredOrigin(import.meta.env?.VITE_PUBLIC_SITE_ORIGIN,PUBLIC_SITE_ORIGIN);
export const apiSiteOrigin=configuredOrigin(import.meta.env?.VITE_API_SITE_ORIGIN,API_SITE_ORIGIN);
const browserOrigin=()=>typeof window==='undefined'?'':window.location.origin;
const apiPath=(path:string)=>path==='/api'||path.startsWith('/api/');

export function apiUrl(value:string,origin=browserOrigin()){
  if(!apiPath(value))return value;
  const native=isNativeApp();
  const base=native||origin===publicSiteOrigin?apiSiteOrigin:(origin||publicSiteOrigin);
  const target=new URL(value,base);
  // Reject URL normalization that would escape the API namespace or origin.
  if(target.origin!==base||!apiPath(target.pathname))throw new Error('Invalid API path.');
  return native||origin===publicSiteOrigin?target.href:`${target.pathname}${target.search}${target.hash}`;
}
function trustedApiUrl(value:string){
  try{const url=new URL(value,browserOrigin()||publicSiteOrigin);return url.origin===apiSiteOrigin&&apiPath(url.pathname);}catch{return false;}
}
export const apiCrossOrigin=(url:string):'use-credentials'|undefined=>trustedApiUrl(apiUrl(url))?'use-credentials':undefined;
export class ApiError extends Error { constructor(public code:string,message:string,public status:number,public details?:Record<string,unknown>){super(message);} }
export async function api<T=any>(url:string,options:RequestInit={}) :Promise<T>{
  const headers=new Headers(options.headers);if(options.body && !(options.body instanceof FormData))headers.set('Content-Type','application/json');
  const native=isNativeApp();
  if(native){
    headers.set('X-LingYing-Native','1');
    const token=getNativeToken();
    if(token&&!headers.has('Authorization'))headers.set('Authorization',`Bearer ${token}`);
  }
  const target=apiUrl(url);
  const response=await fetch(target,{...options,headers,credentials:trustedApiUrl(target)?'include':'same-origin'});
  const data=await response.json().catch(()=>({error:{code:'NETWORK',message:'Unable to reach the server.'}}));
  if(native){
    if(url==='/api/auth/logout'&&response.ok)clearNativeToken();
    else if(response.ok&&typeof data?.session_token==='string')setNativeToken(data.session_token);
    else if(url==='/api/auth/me'&&response.ok&&data?.user===null)clearNativeToken();
  }
  if(!response.ok)throw new ApiError(data.error?.code||'UNKNOWN',data.error?.message||'Something went wrong.',response.status,data.error?.details&&typeof data.error.details==='object'&&!Array.isArray(data.error.details)?data.error.details:undefined);
  return data;
}
export const post=<T=any>(url:string,body:unknown={})=>api<T>(url,{method:'POST',body:JSON.stringify(body)});
export function useApi<T>(url:string|undefined){
  const [state,setState]=useState<{url?:string;data?:T;error?:Error}>({});const [loading,setLoading]=useState(!!url);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    if(!url){setState({});setLoading(false);return;}
    let active=true;const controller=new AbortController();
    setLoading(true);
    setState(current=>current.url===url?{url,data:current.data}:{url});
    api<T>(url,{signal:controller.signal})
      .then(d=>{if(active)setState({url,data:d});})
      .catch(e=>{if(active&&!(e instanceof DOMException&&e.name==='AbortError'))setState(current=>({url,data:current.url===url?current.data:undefined,error:e}));})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;controller.abort();};
  },[url,revision]);
  const refresh=useCallback(()=>setRevision(x=>x+1),[]);
  const setData=useCallback((update:SetStateAction<T|undefined>)=>{
    setState(current=>{
      const currentData=current.url===url?current.data:undefined;
      const next=typeof update==='function'?(update as (prev:T|undefined)=>T|undefined)(currentData):update;
      return{...current,url,data:next};
    });
  },[url]);
  const matched=!!url&&state.url===url;
  return{data:matched?state.data:undefined,error:matched?state.error:undefined,loading:url?loading||!matched:false,refresh,setData};
}
