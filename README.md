# FilaPronta

Plataforma independente para cardápio digital, pedidos, acompanhamento e atendimento pelo WhatsApp de lojas de alimentação. O código-fonte e o deploy são mantidos neste repositório; Lovable não é necessário para desenvolver ou operar a aplicação.

## Desenvolvimento local

Requisitos: Node.js 22 ou mais recente e `npm` (o projeto utiliza apenas `npm`, sem `bun`).

```sh
npm install
npm run dev
```

Configure as variáveis do servidor conforme [`docs/operacao.md`](docs/operacao.md). Para desenvolver sem chamar serviços reais, use valores locais dedicados e uma base Supabase de teste.

## Banco de dados

As migrations revisadas estão em `drizzle/migrations` e os seeds de demonstração ficam separados em `drizzle/seeds`.

O banco de produção utiliza as migrations aplicadas pelo histórico do Supabase (`supabase_migrations.schema_migrations`). **Não execute `npm run db:migrate` contra o banco de produção**, pois o histórico do Drizzle (`drizzle.__drizzle_migrations`) não é usado lá.

Para bancos locais/de teste com Drizzle, configure `SUPABASE_DB_URL` e execute:

```sh
npm run db:migrate
```

## Publicação no Cloudflare Workers

Configure os segredos de produção listados em [`docs/operacao.md`](docs/operacao.md), autentique o Wrangler e publique:

```sh
npm run deploy:cloudflare
```

O deploy não provisiona nem migra o Supabase, não conecta uma instância do WhatsApp e não configura um domínio. Esses passos são separados.

## Verificações

```sh
npm run lint
npm test
npm run build
```
