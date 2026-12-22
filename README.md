<a href="https://codenest-studio.pages.dev/?demo=dessert"><img src="cover.svg" width="100%" alt="Desszertműhely – open the browser demo"></a>

# Desszertműhely

Design a layered cake and preview a custom order in the browser.

[Try the demo](https://codenest-studio.pages.dev/?demo=dessert) · [More projects](https://codenest-studio.pages.dev/#munkak)

**JavaScript, Three.js, CSS** · Interface in Hungarian

## Try it

Explore the menu, select a cake and adjust its ingredients and size. Review the resulting order summary.

## How it works

The menu, flavour selection and cake preview share the configuration chosen by the visitor. The local sample uses an anonymised catalogue. There is no live checkout. Three.js and the bundled fonts include their respective licence files.

## Run locally

Use Node.js 22.12 or later.

```sh
npm test
npm start
```

Open [localhost:4177](http://127.0.0.1:4177/). The server serves the static files in `site/` without a build step.
