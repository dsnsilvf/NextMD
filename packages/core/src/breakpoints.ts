/**
 * Responsive breakpoints (Phase 2.7). A prefixed argument (`md.cols=2`) applies while the SURFACE (the space the host gave the document,
 * not the browser window) is at most that many CSS pixels wide. Smaller breakpoints override larger ones; the unprefixed argument is the base.
 */
export const BREAKPOINTS: Readonly<Record<string, number>> = Object.freeze({ sm: 640, md: 1024, lg: 1280 });
