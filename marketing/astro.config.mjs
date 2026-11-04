import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://slackpipes.com',
  integrations: [
    tailwind(),
    mdx(),
    sitemap({
      // The LLM reference remains accessible, but its layout deliberately uses noindex.
      filter: (page) => new URL(page).pathname !== '/llms/',
    }),
  ],
  output: 'static',
  build: {
    format: 'directory',
  },
});
