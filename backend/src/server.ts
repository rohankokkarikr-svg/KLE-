import express from 'express';
import { configureApp } from './app.js';
import { env } from './config/env.js';
import { warmOfficialWebsiteCache } from './services/officialWebsite.service.js';

const app = express();
configureApp(app);

if (!process.env.VERCEL) {
  app.listen(env.PORT, () => {
    console.log(`CampusGenie API server listening on http://localhost:${env.PORT}`);
    console.log(
      `Supabase configured: ${env.isSupabaseConfigured} | Gemini configured: ${env.isGeminiConfigured}`
    );
    void warmOfficialWebsiteCache();
  });
}

export default app;
