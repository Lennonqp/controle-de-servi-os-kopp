# Demandas Radar

Site para lançar demandas para a equipe de radar, a equipe marcar o que foi feito (ou não) e o administrador baixar a planilha em CSV com as colunas:

`PROJETO; DATA EXEC.; EQUIPAMENTO; LOCALIZAÇÃO; SERVIÇO; RESPONSÁVEL; ESTATUS; OBS:`

## Como publicar na Vercel

1. Na Vercel, crie um projeto a partir desta pasta (pelo GitHub ou com `npx vercel` dentro da pasta).
   - Framework: **Other**
   - Output Directory: **public**
2. No projeto, vá em **Storage → Create → Blob**, escolha acesso **Private** e conecte ao projeto.
   Isso cria a variável `BLOB_READ_WRITE_TOKEN` sozinho.
3. Faça um novo deploy (para a variável entrar).
4. Abra o site e crie a senha do administrador logo em seguida (o primeiro acesso define essa senha).
5. Em **Equipe e senhas**, cadastre os nomes da equipe, os projetos e a senha da equipe.

## Estrutura

- `public/index.html`: telas de login, equipe e administrador
- `api/sessao.js`: primeiro acesso, login e logout
- `api/config.js`: membros, projetos e senhas (só administrador)
- `api/demandas.js`: listar, criar, atualizar e excluir demandas
- `api/csv.js`: exportação da planilha em CSV (separador `;`, abre direto no Excel)
- `api/_lib.js`: armazenamento no Vercel Blob e sessão

Os dados ficam em um arquivo JSON privado no Vercel Blob, com controle para duas pessoas não sobrescreverem a alteração uma da outra.
