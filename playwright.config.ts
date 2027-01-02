import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests/e2e',use:{channel:'chrome',baseURL:'http://127.0.0.1:5174',viewport:{width:360,height:800}},webServer:{command:'npm run dev -w apps/web -- --port 5174 --strictPort',url:'http://127.0.0.1:5174',reuseExistingServer:false,env:{VITE_API_URL:'http://127.0.0.1:5174'}},reporter:'list'});


