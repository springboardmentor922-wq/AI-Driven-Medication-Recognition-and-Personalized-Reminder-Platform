const base=import.meta.env.VITE_API_URL || '';
export const session={get:()=>sessionStorage.getItem('pillsync_token'),set:t=>sessionStorage.setItem('pillsync_token',t),clear:()=>sessionStorage.removeItem('pillsync_token')};
export async function api(path,options={}){
 const headers={...options.headers};
 const token=session.get(); if(token) headers.Authorization='Bearer '+token;
 let body=options.body;
 if(body && !(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body)}
 const res=await fetch(base+'/api'+path,{...options,headers,body});
 if(!res.ok){let data;try{data=await res.json()}catch{};if(res.status===401&&token){session.clear();window.dispatchEvent(new Event('session-expired'))}throw new Error(Array.isArray(data?.detail)?data.detail.map(x=>x.msg).join('; '):data?.detail||'Request failed')}
 if(res.headers.get('content-type')?.includes('text/csv'))return res.blob();
 return res.json();
}
export async function downloadHistory(query){const blob=await api('/history.csv?'+query);const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='pillsync-history.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)}
