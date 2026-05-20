# Teams GE Connector

Conector plug and play para entregar mensagens do Microsoft Teams a um GE HTTP e devolver a resposta ao mesmo usuario no Teams.

O projeto nao implementa a inteligencia do GE. Ele atua como camada de canal:

```text
Microsoft Teams -> Bot Framework -> /api/messages -> GE_API_URL -> resposta ao Teams
```

## Quando Usar

Use este projeto quando cada cliente tiver seu proprio Microsoft Bot/Teams App e voce quiser trocar apenas variaveis de ambiente para apontar para outro GE.

Ele e uma boa base para:

- bots corporativos no Microsoft Teams;
- integracao de Teams com agentes HTTP;
- projetos replicaveis por cliente;
- provas de conceito que depois podem evoluir para producao.

## Pre-Requisitos

- Node.js 18 ou superior.
- Um Azure Bot ou Bot Channels Registration.
- Canal Microsoft Teams habilitado no Bot Framework.
- Uma URL publica HTTPS para este app.
- Um GE HTTP que aceite `POST` com JSON e retorne uma resposta textual.

## Configuracao

Copie `.env.example` e configure as variaveis no ambiente local ou no Azure App Service.

No Windows, o caminho mais simples e usar um arquivo `.env` na raiz do projeto. O app carrega esse arquivo automaticamente.

Variaveis principais:

| Variavel | Obrigatoria | Descricao |
| --- | --- | --- |
| `MICROSOFT_APP_ID` | Sim | Application ID do bot Microsoft. |
| `MICROSOFT_APP_PASSWORD` | Sim | Client secret do bot Microsoft. |
| `MICROSOFT_APP_TENANT_ID` | Sim | Tenant ID do cliente Microsoft. |
| `MICROSOFT_APP_TYPE` | Nao | Padrao `SingleTenant`. |
| `GE_PROVIDER` | Nao | Padrao `simple-json`. Use `google-discovery-engine` para Google Discovery Engine. |
| `GE_API_URL` | Sim | Endpoint HTTP do GE. |
| `GE_AUTH_MODE` | Nao | Padrao `static`. Use `gcloud` para gerar token local com Google Cloud CLI. |
| `GE_AUTH_TOKEN` | Sim | Token usado para autenticar no GE. Nao e obrigatorio quando `GE_AUTH_MODE=gcloud`. |
| `GE_AUTH_HEADER` | Nao | Padrao `Authorization`. |
| `GE_AUTH_SCHEME` | Nao | Padrao `Bearer`. Use vazio se o GE espera apenas o token. |
| `GE_TIMEOUT_MS` | Nao | Padrao `30000`. |
| `GE_PAGE_SIZE` | Nao | Usado no provider `google-discovery-engine`; padrao `10`. |
| `GE_LANGUAGE_CODE` | Nao | Usado no provider `google-discovery-engine`; padrao `pt-BR`. |
| `GE_TIME_ZONE` | Nao | Usado no provider `google-discovery-engine`; padrao `America/Sao_Paulo`. |
| `BOT_DISPLAY_NAME` | Nao | Nome exibido em mensagens didaticas. |
| `PORT` | Nao | Padrao `8080`. |

`AGENT_API_URL` ainda e aceito como alias legado de `GE_API_URL`, mas novos projetos devem usar `GE_API_URL`.

## Contrato Com o GE

O bot envia sempre:

```json
{
  "text": "mensagem do usuario",
  "userId": "id do usuario no Teams",
  "sessionId": "id da conversa no Teams",
  "channel": "msteams"
}
```

O GE deve retornar JSON com um destes campos:

```json
{
  "answer": "resposta preferencial"
}
```

Tambem sao aceitos:

```json
{ "message": "resposta alternativa" }
```

```json
{ "text": "resposta alternativa" }
```

A prioridade de leitura e `answer`, depois `message`, depois `text`.

## Usando Google Discovery Engine

Para o endpoint do seu curl, use este `.env`:

```env
GE_PROVIDER=google-discovery-engine
GE_API_URL=https://discoveryengine.googleapis.com/v1alpha/projects/275418804463/locations/global/collections/default_collection/engines/riogaleaoteste_1778592920975/servingConfigs/default_search:search
GE_AUTH_MODE=gcloud
GE_AUTH_HEADER=Authorization
GE_AUTH_SCHEME=Bearer
GE_PAGE_SIZE=10
GE_LANGUAGE_CODE=en-US
GE_TIME_ZONE=America/Sao_Paulo
GE_TIMEOUT_MS=30000
```

Nesse modo, o conector envia ao Google Discovery Engine um body equivalente ao curl:

```json
{
  "query": "mensagem do usuario",
  "pageSize": 10,
  "queryExpansionSpec": { "condition": "AUTO" },
  "spellCorrectionSpec": { "mode": "AUTO" },
  "relevanceScoreSpec": { "returnRelevanceScore": true },
  "languageCode": "en-US",
  "contentSearchSpec": { "snippetSpec": { "returnSnippet": true } },
  "naturalLanguageQueryUnderstandingSpec": { "filterExtractionCondition": "ENABLED" },
  "userInfo": { "timeZone": "America/Sao_Paulo" }
}
```

Com `GE_AUTH_MODE=gcloud`, o projeto executa internamente:

```cmd
gcloud auth print-access-token
```

Por isso, antes de testar, confirme que o Google Cloud CLI esta instalado e autenticado:

```cmd
gcloud auth login
gcloud auth print-access-token
```

Se aparecer:

```text
'gcloud' nao e reconhecido como um comando interno ou externo
```

isso significa que o Google Cloud CLI nao esta instalado ou nao esta no `PATH` do Windows. Nesse caso voce tem duas opcoes:

1. Instalar o Google Cloud CLI e continuar usando `GE_AUTH_MODE=gcloud`.
2. Usar token manual no `.env` com `GE_AUTH_MODE=static`.

Se voce preferir colar um token manualmente no `.env`, use:

```env
GE_AUTH_MODE=static
GE_AUTH_TOKEN=cole-aqui-o-token-gerado-pelo-gcloud
```

Esse token expira, entao `GE_AUTH_MODE=gcloud` e mais pratico para teste local.

Exemplo completo sem `gcloud` no projeto:

```env
GE_PROVIDER=google-discovery-engine
GE_API_URL=https://discoveryengine.googleapis.com/v1alpha/projects/275418804463/locations/global/collections/default_collection/engines/riogaleaoteste_1778592920975/servingConfigs/default_search:search
GE_AUTH_MODE=static
GE_AUTH_TOKEN=cole-aqui-um-access-token-valido
GE_AUTH_HEADER=Authorization
GE_AUTH_SCHEME=Bearer
GE_PAGE_SIZE=10
GE_LANGUAGE_CODE=en-US
GE_TIME_ZONE=America/Sao_Paulo
GE_TIMEOUT_MS=30000
```

## Rotas

- `GET /`: health check simples do app.
- `POST /api/messages`: endpoint que deve ser configurado no Bot Framework.
- `OPTIONS /api/messages`: resposta 200 para compatibilidade com cenarios de preflight.

No Azure Bot, configure o messaging endpoint como:

```text
https://SEU_HOST_PUBLICO/api/messages
```

## Rodando Localmente

Instale dependencias:

```bash
npm install
```

Compile:

```bash
npm run build
```

Inicie:

```bash
npm start
```

Para testar de ponta a ponta com Teams, exponha a porta local com uma URL HTTPS publica e configure essa URL no Bot Framework.

## Testando Sem Conta Microsoft

Se voce ainda nao tem conta Microsoft, ainda consegue validar o mais importante do plug and play: a comunicacao com o GE.

Crie um arquivo chamado `.env` na raiz do projeto com, no minimo:

```env
GE_PROVIDER=simple-json
GE_API_URL=https://seu-ge.exemplo.com/api/messages
GE_AUTH_MODE=static
GE_AUTH_TOKEN=seu-token
GE_AUTH_HEADER=Authorization
GE_AUTH_SCHEME=Bearer
GE_TIMEOUT_MS=30000
```

Depois rode:

```cmd
npm run test:ge -- "Ola, este e um teste direto para o GE"
```

O comando acima funciona no Prompt de Comando/CMD, PowerShell e terminal do VS Code.

Se preferir configurar variaveis sem `.env`, use a sintaxe correta do seu terminal.

Prompt de Comando/CMD:

```cmd
set GE_API_URL=https://seu-ge.exemplo.com/api/messages
set GE_AUTH_TOKEN=seu-token
set GE_AUTH_HEADER=Authorization
set GE_AUTH_SCHEME=Bearer
set GE_TIMEOUT_MS=30000
npm run test:ge -- "Ola, este e um teste direto para o GE"
```

PowerShell:

```powershell
$env:GE_API_URL="https://seu-ge.exemplo.com/api/messages"
$env:GE_AUTH_TOKEN="seu-token"
$env:GE_AUTH_HEADER="Authorization"
$env:GE_AUTH_SCHEME="Bearer"
$env:GE_TIMEOUT_MS="30000"
npm run test:ge -- "Ola, este e um teste direto para o GE"
```

Esse comando envia para o GE o mesmo payload que o Teams enviaria por meio do bot:

```json
{
  "text": "Ola, este e um teste direto para o GE",
  "userId": "local-test-user",
  "sessionId": "local-test-session",
  "channel": "msteams"
}
```

Se o GE retornar `answer`, `message` ou `text`, a resposta sera impressa no terminal.

Sem uma conta/tenant Microsoft nao e possivel validar o fluxo completo dentro do Microsoft Teams, porque o Bot Framework precisa autenticar o app Microsoft e entregar as activities em `/api/messages`.

## Testes

```bash
npm test
```

Os testes cobrem:

- leitura de respostas `answer`, `message` e `text`;
- erro HTTP do GE;
- timeout;
- header de autenticacao;
- mensagem vazia no bot;
- payload enviado ao GE;
- resposta amigavel quando o GE falha.

## Preparando Para GitHub

Antes de publicar, confirme que arquivos sensiveis nao serao enviados:

- O arquivo `.env` fica apenas localmente e esta no `.gitignore`.
- Use `.env.example` como modelo publico de configuracao.
- `node_modules/` e `dist/` nao devem ser versionados.
- O workflow `.github/workflows/ci.yml` roda `npm ci` e `npm run check` no GitHub Actions.

Fluxo sugerido para primeiro push:

```cmd
git init
git branch -M main
git add .
git status
git commit -m "Initial plug and play Teams GE connector"
git remote add origin https://github.com/SEU_USUARIO/SEU_REPOSITORIO.git
git push -u origin main
```

Antes do commit, revise o resultado de `git status` e confirme que `.env`, `node_modules/` e `dist/` nao aparecem.

## Adaptando Para Outro Cliente ou GE

Para trocar de cliente Microsoft:

1. Crie ou escolha o Azure Bot do cliente.
2. Configure `MICROSOFT_APP_ID`, `MICROSOFT_APP_PASSWORD` e `MICROSOFT_APP_TENANT_ID`.
3. Gere o manifesto Teams a partir de `teams/manifest.template.json`.
4. Configure o endpoint publico `https://SEU_HOST/api/messages`.

Para trocar de GE:

1. Configure `GE_API_URL`.
2. Configure `GE_AUTH_TOKEN`.
3. Ajuste `GE_AUTH_HEADER` e `GE_AUTH_SCHEME` se o GE nao usar `Authorization: Bearer`.
4. Garanta que o GE retorne `answer`, `message` ou `text`.
