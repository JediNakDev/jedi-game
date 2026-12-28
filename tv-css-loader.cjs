/* eslint-disable @typescript-eslint/no-require-imports */
const postcss = require("postcss");
const { transform } = require("lightningcss");

// Older TV browsers discard entire @layer blocks. Collect Tailwind's
// top-level layers in declaration order, including repeated component blocks.
module.exports = function tvCssLoader(source) {
  if (!source.includes("@layer")) return source;

  const layers = new Map();
  postcss.parse(source).each((rule) => {
    if (rule.type !== "atrule" || rule.name !== "layer") return;
    for (const name of postcss.list.comma(rule.params)) {
      if (!layers.has(name)) layers.set(name, []);
      if (rule.nodes) layers.get(name).push(...rule.nodes);
    }
  });

  const fallback = postcss.root({ nodes: [...layers.values()].flat() });
  const { code } = transform({
    filename: this.resourcePath,
    code: Buffer.from(fallback.toString()),
    targets: { chrome: 80 << 16 },
  });

  return source + "\n@supports not (color: revert-layer) {\n" + code + "\n}";
};
