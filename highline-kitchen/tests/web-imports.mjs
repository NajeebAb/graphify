// Lets Node tests import the 3D modules: '/vendor/…' and '/js/…' mean the files the site serves, and fetch reads the site's own files.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
const site = new URL('../public/', import.meta.url);
registerHooks({ resolve: (name, ctx, next) => next(/^\/(vendor|js)\//.test(name) ? new URL(name.slice(1), site).href : name, ctx) });
const real = globalThis.fetch;
globalThis.fetch = async (url, o) => (typeof url === 'string' && url.startsWith('/') ? new Response(readFileSync(new URL(url.slice(1), site))) : real(url, o));
