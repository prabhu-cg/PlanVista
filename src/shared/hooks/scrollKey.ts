import type { Location } from 'react-router';

/**
 * React Router gives every fresh document load the key "default", which would restore one
 * page's scroll position onto another. Those loads are keyed by address instead.
 */
export const scrollKey = (location: Location) =>
  location.key === 'default' ? `${location.pathname}${location.hash}` : location.key;
