// Never store the thought text alongside its deletion credential.
const storageKey = "querencia.guestReceipts";
export function receipts(): {token:string;time:number}[] {
  try {
    const entries = JSON.parse(sessionStorage.getItem(storageKey) || "[]");
    return entries.filter((e:{token:string;time:number}) =>
      typeof e.token==="string" && Number.isFinite(e.time));
  } catch { return []; }
}
export function remember(token:string){
  try {
    sessionStorage.setItem(storageKey,JSON.stringify([{token,time:Date.now()},...receipts()]));
    return true;
  } catch { return false; }
}
export function forget(token?:string){
  try {
    if (!token) sessionStorage.removeItem(storageKey);
    else sessionStorage.setItem(storageKey,JSON.stringify(receipts().filter(e=>e.token!==token)));
  } catch { /* Storage may be disabled. Manual keys still work. */ }
}
