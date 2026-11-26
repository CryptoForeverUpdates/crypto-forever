/**
 * env.ts — centralised environment flags.
 *
 * `isDev` is replaced at build time by Vite:
 *   - Development server  (`vite dev`):   true
 *   - Production build    (`vite build`):  false  (dead-code eliminated)
 *
 * Use this flag to guard demo/dev-only UI so production builds never
 * expose the Demo Role Switcher, PremiumDemoGate demo buttons, or any
 * other synthetic-access controls.
 */
export const isDev = import.meta.env.DEV;
