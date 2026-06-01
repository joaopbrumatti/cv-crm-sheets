# CV CRM → Google Sheets (automacao de unidades)

Extrai as **unidades** da API **CVDW** (CV Data Warehouse / CV CRM), identifica
quais estao **disponiveis para venda** e grava tudo numa planilha do **Google
Sheets**, atualizando **a cada 20 minutos**.

A planilha tem duas abas:

- **Unidades** — uma linha por unidade (empreendimento, bloco, unidade, tipologia,
  area, valor, situacao e uma coluna `Disponivel p/ venda` = Sim/Nao).
- **Resumo** — totais de disponiveis/indisponiveis por empreendimento, contagem
  por situacao e horario da ultima atualizacao.

---

## 1. Pre-requisitos

- [Node.js](https://nodejs.org) 18 ou superior.
- Credenciais da **API CVDW** do cliente (subdominio, email e token) — fornecidas
  pelo proprio CV CRM.
- Uma **Service Account** do Google Cloud (passo 3).

## 2. Instalacao

```powershell
cd cv-crm-sheets
npm install
copy .env.example .env   # depois edite o .env
```

## 3. Criar a Service Account do Google

1. Acesse <https://console.cloud.google.com/> e crie (ou escolha) um projeto.
2. Em **APIs e servicos → Biblioteca**, ative **Google Sheets API** e **Google Drive API**.
3. Em **APIs e servicos → Credenciais → Criar credenciais → Conta de servico**.
4. Criada a conta, abra-a → aba **Chaves → Adicionar chave → JSON**. Baixe o arquivo.
5. Salve esse JSON em `cv-crm-sheets/credentials/service-account.json`.

> O email da conta de servico (algo como `nome@projeto.iam.gserviceaccount.com`)
> sera o "dono" da planilha criada. Por isso o script a compartilha com o seu
> email (`SHARE_WITH_EMAIL`) para ela aparecer no seu Google Drive.

## 4. Configurar o `.env`

Edite o arquivo `.env` (copiado de `.env.example`):

| Variavel | O que e |
|---|---|
| `CVCRM_SUBDOMAIN` | subdominio do cliente (ex: `construtora` de `construtora.cvcrm.com.br`) |
| `CVCRM_EMAIL` / `CVCRM_TOKEN` | credenciais da API CVDW |
| `GOOGLE_CREDENTIALS_PATH` | caminho do JSON da service account |
| `SPREADSHEET_ID` | deixe **vazio** na 1a vez (o script cria a planilha) |
| `SHARE_WITH_EMAIL` | seu email para receber acesso a planilha |
| `CODIGOS_DISPONIVEIS` | codigos de `situacao_mapa_disponibilidade` = disponivel (padrao `1`) |
| `CRON_SCHEDULE` | padrao `*/20 * * * *` (a cada 20 min) |

## 5. Primeira execucao (cria a planilha)

```powershell
npm run run-once
```

Isso busca os dados, **cria a planilha**, compartilha com seu email e grava o ID
em `.state.json`. O link aparece no console. As proximas execucoes reaproveitam
a mesma planilha.

## 6. Rodar a cada 20 minutos

### Opcao A — processo continuo (node-cron) — multiplataforma

```powershell
npm start
```

Mantem o processo vivo e dispara o ciclo a cada 20 min. Simples, mas o terminal
precisa ficar aberto (em servidor, use `pm2` ou um service).

### Opcao B — Agendador de Tarefas do Windows (recomendado p/ PC do cliente)

Roda sem terminal aberto. Crie a tarefa com `run-once` (que faz **um** ciclo e sai):

```powershell
$node = (Get-Command node).Source
$proj = "C:\Users\USER\cv-crm-sheets"
$acao = New-ScheduledTaskAction -Execute $node -Argument "src\index.js" -WorkingDirectory $proj
$gatilho = New-ScheduledTaskTrigger -Once -At (Get-Date) `
  -RepetitionInterval (New-TimeSpan -Minutes 20)
Register-ScheduledTask -TaskName "CV CRM Sheets" -Action $acao -Trigger $gatilho `
  -Description "Atualiza planilha de unidades do CV CRM a cada 20 min"
```

> Na Opcao B, deixe `CRON_SCHEDULE` de lado — quem agenda e o Windows.
> Cada execucao roda `src/index.js` uma vez.

### Opcao C — VPS Linux

Use `crontab -e` e adicione:

```
*/20 * * * * cd /caminho/cv-crm-sheets && /usr/bin/node src/index.js >> run.log 2>&1
```

---

## Ajustes finos

- **Nomes de campos da API:** o CVDW pode nomear campos de forma diferente entre
  instalacoes. O mapeamento esta em `src/transform.js` (funcao `unidadeToRow`),
  que ja tenta varios nomes comuns. Se alguma coluna vier vazia, rode
  `npm run run-once` e inspecione um registro cru para descobrir o nome real do
  campo, e adicione-o na lista do `pick(...)`.
- **URL base da API:** se o acesso CVDW do cliente usar outro host, ajuste
  `BASE_URL` em `src/cvcrm.js`.
- **O que conta como "disponivel":** o codigo `situacao_mapa_disponibilidade` do CV
  (1=Disponivel, 2=Reservada, 3=Vendida, 4=Bloqueada, 5=Reservada). Ajuste em
  `CODIGOS_DISPONIVEIS` no `.env` e o mapa de rotulos em `MAPA_LABELS` (`src/transform.js`).

## Estrutura

```
src/
  config.js      carrega e valida o .env
  cvcrm.js       cliente da API CVDW (paginacao automatica)
  transform.js   monta as tabelas Unidades e Resumo
  sheets.js      cria/atualiza a planilha (Sheets + Drive)
  index.js       um ciclo completo (run-once)
  scheduler.js   loop a cada 20 min (node-cron)
```
