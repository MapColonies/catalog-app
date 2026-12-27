import { BaseMapStatusSymbologyOptions } from '@map-colonies/react-components';

/**
 * Status symbology (badge colors, icons and border) of base maps: default, preview and broken (has unresolved layers).
 * The single source for the basemaps list and for the map (`<CesiumMap baseMapStatusSymbology>`), so both look the same.
 */
export const BASEMAP_STATUS_SYMBOLOGY: BaseMapStatusSymbologyOptions = {
  default: {
    color: 'var(--mdc-theme-secondary)',
    textColor: '#0F172A',
    icon: 'mc-icon-Default-Filled',
  },
  preview: { color: '#a855f7', textColor: '#FFFFFF', icon: 'mc-icon-Show' },
  broken: {
    color: 'var(--mdc-theme-gc-error-high)',
    textColor: '#0F172A',
    icon: 'mc-icon-No-Entry',
  },
  // Border of a thumbnail with badges; its color is that of the badge by priority: broken, default, preview
  borderWidth: 1,
};
