import { remarkNpm, rehypeCodeDefaultOptions } from "fumadocs-core/mdx-plugins";
import { defineConfig } from "fumadocs-mdx/config";

export default defineConfig({
	mdxOptions: {
		remarkPlugins: [remarkNpm],
		rehypeCodeOptions: {
			themes: {
				light: "github-light",
				dark: "github-dark",
			},
			transformers: [...(rehypeCodeDefaultOptions.transformers ?? [])],
			langs: ["js", "jsx", "ts", "tsx"],
		},
	},
});
