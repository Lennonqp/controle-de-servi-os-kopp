import { protegido,
  carregar, alterar, gerarHash, conferirSenha, criarCookie, COOKIE_SAIR,
  lerSessao, json, erro, corpo, texto, configPublica,
} from './_lib.js';
import crypto from 'node:crypto';

export const GET = protegido(async function get(req) {
  const banco = await carregar();
  if (!banco) return json({ configurado: false });
  const sessao = lerSessao(req, banco.config);
  return json({
    configurado: true,
    sessao,
    config: configPublica(banco.config),
  });
});

export const POST = protegido(async function post(req) {
  const b = await corpo(req);

  if (b.acao === 'sair') {
    return json({ ok: true }, 200, { 'set-cookie': COOKIE_SAIR });
  }

  if (b.acao === 'configurar') {
    const senha = String(b.senha || '');
    if (senha.length < 6) return erro('A senha precisa ter pelo menos 6 caracteres.');
    const r = await alterar((banco) => {
      if (banco) return { erro: 'O sistema já foi configurado.', status: 409 };
      const config = {
        senhaAdmin: gerarHash(senha),
        senhaEquipe: null,
        segredo: crypto.randomBytes(32).toString('hex'),
        versaoAdmin: 1,
        versaoEquipe: 1,
        membros: [],
        projetos: [],
      };
      return { banco: { config, demandas: [] }, config };
    });
    if (r.erro) return erro(r.erro, r.status);
    return json({ ok: true }, 200, { 'set-cookie': criarCookie(r.config, 'admin', 'Administrador') });
  }

  if (b.acao === 'entrar') {
    const banco = await carregar();
    if (!banco) return erro('O sistema ainda não foi configurado.', 409);
    const { config } = banco;
    await new Promise((ok) => setTimeout(ok, 400)); // atrasa tentativas seguidas

    if (b.perfil === 'admin') {
      if (!conferirSenha(String(b.senha || ''), config.senhaAdmin)) return erro('Senha incorreta.', 401);
      return json({ ok: true }, 200, { 'set-cookie': criarCookie(config, 'admin', 'Administrador') });
    }

    if (b.perfil === 'equipe') {
      if (!config.senhaEquipe) return erro('O administrador ainda não criou a senha da equipe.', 409);
      const nome = texto(b.nome, 60);
      if (!nome) return erro('Escolha o seu nome.');
      if (!(config.membros || []).includes(nome)) return erro('Nome não cadastrado.');
      if (!conferirSenha(String(b.senha || ''), config.senhaEquipe)) return erro('Senha incorreta.', 401);
      return json({ ok: true }, 200, { 'set-cookie': criarCookie(config, 'equipe', nome) });
    }
  }

  return erro('Ação inválida.');
});
