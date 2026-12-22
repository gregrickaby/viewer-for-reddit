/*
 * The desktop navigation's collapsed or expanded choice. The browser writes the cookie and the
 * root layout's script reads it before first paint; the server never does, so this module must
 * load in the browser.
 */

export const NAV_COOKIE = 'rv_nav'

export type NavState = 'expanded' | 'collapsed'

/** Puts the choice on `<html data-nav>`. Without script there is no attribute, and no button. */
export const NAV_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )${NAV_COOKIE}=(expanded|collapsed)(?:;|$)/);document.documentElement.setAttribute("data-nav",m?m[1]:"expanded")}catch(e){}})()`
