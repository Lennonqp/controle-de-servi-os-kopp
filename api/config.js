import { protegido, carregar, alterar, gerarHash, lerSessao, criarCookie, json, erro, corpo, texto, configPublica } from './_lib.js';

function lista(v, max) {
  if (!Array.isArray(v)) return [];
  const itens = v.map((x) => texto(x, max)).filter(Boolean);
  return [...new Set(itens)].slice(0, 200);
}

export const POST = protegido(async function post(req) {
  const banco = await carregar();
  const sessao = banco && lerSessao(req, banco.config);
  if (!sessao || sessao.perfil !== 'admin') return erro('Acesso restrito ao administrador.', 401);

  const b = await corpo(req);
  if (b.senhaEquipe && String(b.senhaEquipe).length < 4) return erro('A senha da equipe precisa ter pelo menos 4 caracteres.');
  if (b.senhaAdmin && String(b.senhaAdmin).length < 6) return erro('A senha do administrador precisa ter pelo menos 6 caracteres.');

  const r = await alterar((atual) => {
    const config = { ...atual.config };
    if (b.membros !== undefined) config.membros = lista(b.membros, 60);
    if (b.projetos !== undefined) config.projetos = lista(b.projetos, 80);
    if (b.senhaEquipe) {
      config.senhaEquipe = gerarHash(String(b.senhaEquipe));
      config.versaoEquipe = (config.versaoEquipe || 1) + 1; // derruba quem estava logado com a senha antiga
    }
    if (b.senhaAdmin) {
      config.senhaAdmin = gerarHash(String(b.senhaAdmin));
      config.versaoAdmin = (config.versaoAdmin || 1) + 1;
    }
    return { banco: { ...atual, config }, config };
  });
  if (r.erro) return erro(r.erro, r.status);
  const cabecalhos = b.senhaAdmin ? { 'set-cookie': criarCookie(r.config, 'admin', 'Administrador') } : {};
  return json({ ok: true, config: configPublica(r.config) }, 200, cabecalhos);
});
