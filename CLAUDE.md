# Regras do Projeto (CLAUDE.md)

- Nunca acessar nem alterar o banco de dados diretamente.
- Criar ou alterar migrations SQL somente quando solicitado explicitamente.
- Nunca imprimir, registrar ou expor segredos, tokens, chaves Pix ou variáveis de ambiente sensíveis.
- Sempre trabalhar em uma branch nova e abrir um pull request; nunca fazer merge diretamente.
- Rodar `npx tsc --noEmit`, `npm run lint` e `npm test` antes de concluir qualquer tarefa.
