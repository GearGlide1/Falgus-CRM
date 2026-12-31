import {defineConfig,loadEnv} from 'vite';
import react from '@vitejs/plugin-react';
import {VitePWA} from 'vite-plugin-pwa';
export default defineConfig(({mode})=>{const env=loadEnv(mode,'../..','');return {envDir:'../..',plugins:[react(),VitePWA({registerType:'autoUpdate',includeAssets:['logo.png'],manifest:{name:'Falgus CRM · Compost Sales Ops',short_name:'Falgus',theme_color:'#3262D7',background_color:'#F5F6FA',display:'standalone',icons:[{src:'/logo.png',sizes:'150x150',type:'image/png'}]},workbox:{globPatterns:['**/*.{js,css,html,png,woff2}'],navigateFallbackDenylist:[/^\/api/]}})],define:{'import.meta.env.VITE_DATA_MODE':JSON.stringify(env.VITE_DATA_MODE|| (mode==='live'?'live':'demo'))},build:{target:'es2022'},server:{host:'127.0.0.1',proxy:{'/api':'http://localhost:4000'}}}});
