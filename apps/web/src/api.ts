import type {Api} from '../../../packages/shared/src/index';
export const demo=import.meta.env.VITE_DATA_MODE!=='live';
export const api:Api=(await (import.meta.env.VITE_DATA_MODE==='live'?import('./live'):import('./demo'))).api;
