// Prints every HTTP route the Express app serves, as JSON, by walking the router tree.
// Used by the security review to build the endpoint inventory from the code instead of by hand.
//   npx tsx scripts/list-routes.ts > routes.json
process.env.NODE_ENV ??= 'test';
const { createApp } = await import('../src/app.js');

type Layer = { route?: { path: string | string[]; methods: Record<string, boolean>; stack: { name: string }[] }; name: string; handle: any; regexp: RegExp };

const mountPath = (re: RegExp) =>
  re.source.replace('^', '').replace('\\/?(?=\\/|$)', '').replace(/\\\//g, '/').replace(/\(\?:\(\[\^\\\/\]\+\?\)\)/g, ':param').replace('/?$', '').replace('$', '');

const out: { method: string; path: string; handlers: string[] }[] = [];
function walk(stack: Layer[], prefix: string) {
  for (const layer of stack) {
    if (layer.route) {
      const paths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
      for (const p of paths) {
        for (const m of Object.keys(layer.route.methods)) out.push({ method: m.toUpperCase(), path: (prefix + p).replace(/\/+/g, '/'), handlers: layer.route.stack.map((s) => s.name) });
      }
    } else if (layer.name === 'router' && layer.handle?.stack) {
      walk(layer.handle.stack, prefix + mountPath(layer.regexp));
    }
  }
}
walk((createApp() as any)._router.stack, '');
const seen = new Set<string>();
console.log(JSON.stringify(out.filter((r) => !seen.has(r.method + r.path) && seen.add(r.method + r.path)), null, 1));
process.exit(0);
