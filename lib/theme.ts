/** Light, dark, or whatever the computer is set to. Kept in a cookie, so that the page never arrives in the wrong one. */
export type Theme = 'light' | 'dark' | 'system';
export const THEME_COOKIE = 'theme';
export const readTheme = (value: string | undefined): Theme => (value === 'light' || value === 'dark' ? value : 'system');
/** The page background of each, for the browser's own bars. */
export const GROUND = { light: '#F3F6F3', dark: '#0F1613' };
