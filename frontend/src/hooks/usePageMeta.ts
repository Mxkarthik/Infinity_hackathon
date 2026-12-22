import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { appConfig, findNavItemByPath } from '@/config';
import type { NavItemConfig } from '@/types';

/**
 * Resolves the active navigation metadata from the current route
 * and keeps the browser document title synchronized.
 */
export function usePageMeta(): NavItemConfig {
  const { pathname } = useLocation();
  const activeItem = findNavItemByPath(pathname);

  useEffect(() => {
    document.title = `${activeItem.pageTitle} — ${appConfig.name}`;
  }, [activeItem.pageTitle]);

  return activeItem;
}
