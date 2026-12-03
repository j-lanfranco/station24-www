## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)

## Brand

`brand.tokens.json` holds the agents.host workspace's brand as design tokens, and `public/brand.css` (served as `/brand.css`, linked in `src/layouts/Layout.astro`) the `--brand-*` CSS variables made from it. The site serves both itself and never links a stylesheet from agents.host. Both files are agents.host's: when the workspace's brand changes, `site_brand_sync` replaces them through a preview and a deploy, so never edit them by hand.
