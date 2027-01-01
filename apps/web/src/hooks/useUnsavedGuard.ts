import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';
import { t } from '../i18n';
const dirtyForms = new Set<object>();
export const hasUnsavedChanges = () => dirtyForms.size > 0 || Boolean(document.querySelector('form[data-dirty="true"]'));
export function confirmLeave() { return !hasUnsavedChanges() || window.confirm(t('You have unsaved changes. Leave this page?')); }
export function useUnsavedGuard(dirty: boolean) {
 const key = useRef({});
 useEffect(() => {
  const id=key.current; if(dirty) dirtyForms.add(id); else dirtyForms.delete(id);
  const saved=()=>dirtyForms.delete(id); window.addEventListener('crm:saved',saved);
  return ()=>{dirtyForms.delete(id);window.removeEventListener('crm:saved',saved)};
 },[dirty]);
}
export function NavigationGuard() {
 const blocker=useBlocker(({currentLocation,nextLocation})=>currentLocation.pathname!==nextLocation.pathname&&hasUnsavedChanges());
 useEffect(()=>{if(blocker.state==='blocked'){if(window.confirm(t('You have unsaved changes. Leave this page?')))blocker.proceed();else blocker.reset()}},[blocker]);
 useEffect(()=>{const beforeUnload=(e:BeforeUnloadEvent)=>{if(hasUnsavedChanges()){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',beforeUnload);return ()=>window.removeEventListener('beforeunload',beforeUnload)},[]);
 return null;
}
