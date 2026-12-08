# CapCapacity — website institucional

Página estática de apresentação da CapCapacity. Não usa React nem build:
é apenas HTML, CSS e um pequeno script. Fica separada da aplicação principal
(`src/`), que continua a ser a plataforma.

## Ver localmente

Abre `index.html` no browser. Para evitar restrições de `file://`, podes servir
a pasta:

```bash
cd institucional
python3 -m http.server 4321
```

Depois abre <http://localhost:4321>.

## Estrutura

```
institucional/
├── index.html              # página completa
├── favicon.ico
└── assets/
    ├── styles.css          # estilos (tokens da marca)
    ├── main.js             # links da plataforma, ano, menu móvel
    ├── img/
    │   └── hero-cnc.webp
    └── team/               # 6 retratos ilustrados (placeholders)
        ├── ines-carvalho.svg
        ├── miguel-ferreira.svg
        ├── sofia-almeida.svg
        ├── tiago-moreira.svg
        ├── beatriz-lopes.svg
        └── rafael-nunes.svg
```

## Substituir os founders

Os nomes, funções, biografias e retratos são **placeholders**. Para os trocar:

1. Coloca as fotografias em `assets/team/` (JPG, PNG ou WebP, de preferência
   com proporção 4:5 e pelo menos 800 × 1000 px).
2. Em `index.html`, na secção `id="equipa"`, atualiza por cada founder:
   - o `src` da imagem e o `alt`;
   - o `<h3>` (nome);
   - `.founder-role` (função);
   - `.founder-bio` (descrição curta).
3. Podes apagar os `.svg` antigos depois de trocar os caminhos.

As imagens têm `width="480" height="600"`, por isso mantém a mesma proporção
para não haver saltos de layout.

## Ligação para o site principal

O endereço está em `assets/main.js`:

```js
const appBase = isLocal ? "http://localhost:3000" : "https://app.capcapacity.tech";
```

- Em `localhost`, `127.0.0.1` ou ao abrir o ficheiro diretamente, os botões
  apontam para a app local (`http://localhost:3000`).
- Em produção, apontam para `https://app.capcapacity.tech`. **Mantém este domínio
  alinhado com** o endereço real da plataforma.
- Os links usam `data-app-link="/"`, `"/offers"`, etc., por isso basta alterar
  o `appBase` num único sítio.

## Publicar

Sendo estático, pode ser publicado em qualquer hosting de ficheiros (Netlify,
Vercel, Cloudflare Pages, GitHub Pages, S3, Nginx). Basta enviar o conteúdo de
`institucional/`. Não precisa de `pnpm install` nem de build.

## Notas

- Tipografia carregada do Google Fonts (Archivo + IBM Plex Sans). Sem rede, cai
  para fontes do sistema.
- Layout responsivo, navegação por teclado, foco visível e `prefers-reduced-motion`.
- O link para a plataforma abre na mesma janela. Se preferires nova janela,
  acrescenta `target="_blank" rel="noopener"` aos links com `data-app-link`.
