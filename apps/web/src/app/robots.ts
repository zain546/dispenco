import type { MetadataRoute } from 'next';
import { marketingConfig } from '@/components/marketing/config';

const privateAppRoutes = [
  '/api/',
  '/login',
  '/signup',
  '/onboarding',
  '/dashboard',
  '/inventory',
  '/pos',
  '/prescriptions',
  '/purchases',
  '/suppliers',
  '/sales',
  '/customers',
  '/reports',
  '/returns',
  '/transfers',
  '/settings',
  '/chain',
  '/integrations',
  '/team',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: [
          'Googlebot',
          'Bingbot',
          'OAI-SearchBot',
          'Claude-SearchBot',
          'PerplexityBot',
        ],
        allow: '/',
        disallow: privateAppRoutes,
      },
      {
        userAgent: '*',
        allow: '/',
        disallow: privateAppRoutes,
      },
    ],
    sitemap: `${marketingConfig.url}/sitemap.xml`,
    host: marketingConfig.url,
  };
}
