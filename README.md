# Portfólio de Pedro Lucas Santos Ferreira

Site de apresentação feito a partir do currículo. Vite, Three.js (relevo topográfico do topo) e GSAP (abertura, linha da trajetória e prévia dos projetos).

## Rodar

```bash
npm install
npm run dev
```

## Publicar

`npm run build` gera a pasta `dist/` com caminhos relativos, que funciona na Vercel (framework "Vite") e no GitHub Pages.

## Onde editar

- Textos, trajetória e projetos: `index.html`
- Cores e tipografia: variáveis no topo de `src/style.css`
- Relevo 3D: `src/terrain.js`
- Animações: `src/main.js`
- Formulário de contato: chave do Web3Forms em `WEB3FORMS_KEY`, no `src/main.js`
- Imagens dos projetos: `public/projetos/`
