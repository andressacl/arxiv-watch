# arXiv Watch

Extensão de navegador (Chrome, Edge, Brave — qualquer Chromium) que consulta
a API pública do arXiv em segundo plano e dispara uma notificação nativa do
sistema quando um paper novo bate com suas palavras-chave.

## Como instalar (modo desenvolvedor)

1. Abra `chrome://extensions` (ou `edge://extensions`).
2. Ative o **Modo do desenvolvedor** (canto superior direito).
3. Clique em **Carregar sem compactação** ("Load unpacked").
4. Selecione a pasta `arxiv-watch` (esta pasta).
5. A extensão aparece na barra de ferramentas. Clique no ícone e depois em
   **Configurações** para adicionar suas palavras-chave.

## Como usar

- **Palavras-chave**: adicione termos ou frases (ex.: `diffusion models`,
  `protein folding`). Frases com mais de uma palavra são buscadas como
  expressão exata.
- **Combinar como**: escolha se um paper precisa bater com *qualquer* palavra-chave
  (OR) ou com *todas* (AND).
- **Categorias** (opcional): restrinja a busca a categorias do arXiv, como
  `cs.CL`, `cs.LG`, `q-bio.BM`. Lista completa em
  `arxiv.org/category_taxonomy`.
- **Frequência**: de 15 minutos a 24 horas. A checagem roda mesmo com o
  navegador em segundo plano (não precisa da aba aberta), mas só funciona
  enquanto o navegador estiver aberto — Manifest V3 não permite alarmes com o
  navegador totalmente fechado.
- Clique no ícone **↻** no popup para forçar uma checagem imediata.
- Clicando em uma notificação ou em um item da lista, o paper abre em uma
  nova aba no arXiv.

## Personalização rápida

- **Trocar os ícones**: substitua os arquivos em `icons/` (16, 48 e 128 px).
- **Mudar a paleta de cores**: edite as variáveis `:root` no topo de
  `style.css` e `popup.css`.
- **Limite de notificações por checagem**: no `background.js`, a constante
  `toNotify = papers.slice(0, 5)` limita a 5 notificações individuais por
  ciclo (o resto é resumido em uma notificação agregada).


## Como funciona 

- `background.js` é um *service worker* que usa `chrome.alarms` para rodar
  periodicamente.
- A cada execução, monta uma query para
  `https://export.arxiv.org/api/query` (a API oficial, formato Atom/XML) e
  ordena por data de submissão.
- Compara os IDs retornados com os já vistos (guardados em
  `chrome.storage.local`) e notifica só os novos via `chrome.notifications`.
- Não há servidor externo, backend próprio nem envio de dados a terceiros —
  tudo roda localmente, direto entre a extensão e a API do arXiv.

## Limitações 

- A API do arXiv não tem *webhooks* — a extensão precisa fazer *polling*
  (checagem periódica), não há como ser avisado instantaneamente no exato
  segundo da submissão.
- Alarmes de extensão só rodam com o navegador aberto (mesmo minimizado).