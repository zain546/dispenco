import type { MetadataRoute } from 'next';
import { blogPosts } from '@/components/marketing/blog-content';
import { marketingConfig } from '@/components/marketing/config';
import { supportArticles } from '@/components/marketing/support-content';

const CORE_ROUTES: Array<{
  path: string;
  lastModified: string;
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]['changeFrequency']>;
  priority: number;
}> = [
  {
    path: '',
    lastModified: '2026-11-30',
    changeFrequency: 'weekly',
    priority: 1.0,
  },
  {
    path: '/pharmacy-pos-software-pakistan',
    lastModified: '2026-11-30',
    changeFrequency: 'weekly',
    priority: 0.9,
  },
  {
    path: '/medicine-expiry-tracking-software',
    lastModified: '2026-11-30',
    changeFrequency: 'weekly',
    priority: 0.9,
  },
  {
    path: '/medical-store-khata-software',
    lastModified: '2026-11-30',
    changeFrequency: 'weekly',
    priority: 0.9,
  },
  {
    path: '/multi-store-pharmacy-software',
    lastModified: '2026-11-30',
    changeFrequency: 'weekly',
    priority: 0.9,
  },
  {
    path: '/features/pharmacy-pos-billing',
    lastModified: '2026-11-30',
    changeFrequency: 'weekly',
    priority: 0.9,
  },
  {
    path: '/features/batch-expiry-tracking',
    lastModified: '2026-11-30',
    changeFrequency: 'weekly',
    priority: 0.9,
  },
  {
    path: '/features/customer-khata-ledger',
    lastModified: '2026-11-30',
    changeFrequency: 'weekly',
    priority: 0.9,
  },
  {
    path: '/blog',
    lastModified: '2026-11-30',
    changeFrequency: 'weekly',
    priority: 0.8,
  },
  {
    path: '/support',
    lastModified: '2026-11-30',
    changeFrequency: 'weekly',
    priority: 0.8,
  },
  {
    path: '/contact',
    lastModified: '2026-11-30',
    changeFrequency: 'monthly',
    priority: 0.7,
  },
  {
    path: '/privacy',
    lastModified: '2026-11-30',
    changeFrequency: 'yearly',
    priority: 0.4,
  },
  {
    path: '/terms',
    lastModified: '2026-11-30',
    changeFrequency: 'yearly',
    priority: 0.4,
  },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const staticEntries: MetadataRoute.Sitemap = CORE_ROUTES.map(
    ({ path, lastModified, changeFrequency, priority }) => ({
      url: `${marketingConfig.url}${path}`,
      lastModified: new Date(lastModified),
      changeFrequency,
      priority,
    }),
  );

  const blogEntries: MetadataRoute.Sitemap = blogPosts.map(({ slug, publishedAt }) => ({
    url: `${marketingConfig.url}/blog/${slug}`,
    lastModified: new Date(publishedAt),
    changeFrequency: 'monthly',
    priority: 0.7,
  }));

  const supportEntries: MetadataRoute.Sitemap = supportArticles.map(({ slug }) => ({
    url: `${marketingConfig.url}/support/${slug}`,
    lastModified: new Date('2026-11-30'),
    changeFrequency: 'monthly',
    priority: 0.7,
  }));

  return [...staticEntries, ...blogEntries, ...supportEntries];
}
