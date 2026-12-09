import { apiUrl, type DesignTemplate } from '@/lib/api';

/**
 * The gallery for a server page. Fetched on every visit, so a template a manager adds or hides
 * shows at once; null when the API cannot be reached, so the page can say so.
 */
export async function loadTemplates(): Promise<DesignTemplate[] | null> {
  try {
    const res = await fetch(`${apiUrl}/design/templates`, { cache: 'no-store' });
    return res.ok ? ((await res.json()) as DesignTemplate[]) : null;
  } catch {
    return null;
  }
}
