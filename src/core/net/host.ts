/** The live site's own host. Everything else (preview deploys, the dev server) may show previews of what is not on yet */
export const PRODUCTION_HOST = 'mvit-world.pages.dev';
export const isPreviewHost = (host: string = typeof window !== 'undefined' ? window.location.hostname : ''): boolean => host !== PRODUCTION_HOST;
