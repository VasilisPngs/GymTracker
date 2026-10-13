import { registerHooks } from "node:module";

const workers = new URL("./cloudflare-workers.mjs", import.meta.url).href;

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "cloudflare:workers") return { url: workers, shortCircuit: true };
    return next(specifier, context);
  }
});
