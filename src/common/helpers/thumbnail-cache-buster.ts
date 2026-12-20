const CACHE_BUSTER_PARAM = 'v';

let cacheBuster = Date.now().toString();

export const refreshThumbnailCacheBuster = (): void => {
  cacheBuster = Date.now().toString();
};

export const withThumbnailCacheBuster = (url: string): string => {
  if (url === '' || url.startsWith('data:')) {
    return url;
  }

  const hashIndex = url.indexOf('#');
  const base = hashIndex === -1 ? url : url.slice(0, hashIndex);
  const fragment = hashIndex === -1 ? '' : url.slice(hashIndex);
  const separator = base.includes('?') ? '&' : '?';

  return `${base}${separator}${CACHE_BUSTER_PARAM}=${cacheBuster}${fragment}`;
};
