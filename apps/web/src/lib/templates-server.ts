import { cache } from 'react';
import { serverApiUrl, type DesignTemplate, type Product } from '@/lib/api';

/**
 * The gallery for a server page. Fetched on every visit, so a template a manager adds or hides
 * shows at once; null when the API cannot be reached, so the page can say so.
 */
export const loadTemplates = cache(() => load<DesignTemplate[]>('/design/templates'));

/** The catalog, for prices on a server page; null when the API cannot be reached. */
export const loadProducts = cache(() => load<Product[]>('/catalog/products'));

async function load<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${serverApiUrl}${path}`, { cache: 'no-store' });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}
