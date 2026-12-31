import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests/e2e',use:{channel:'chrome',baseURL:'http://127.0.0.1:5173',viewport:{width:360,height:800}},webServer:{command:'npm run dev -w apps/web -- --port 5173',url:'http://127.0.0.1:5173',reuseExistingServer:true},reporter:'list'});


