import { protegido,
  carregar, alterar, lerSessao, json, erro, corpo, texto, dataValida, hojeBR, novoId, STATUS,
} from './_lib.js';

async function autenticar(req) {
  const banco = await carregar();
  const sessao = banco && lerSessao(req, banco.config);
  return { banco, sessao };
}

function montarDemanda(d, quem) {
  const status = STATUS.includes(d.status) ? d.status : 'PENDENTE';
  const agora = new Date().toISOString();
  return {
    id: novoId(),
    projeto: texto(d.projeto, 80),
    equipamento: texto(d.equipamento, 60),
    localizacao: texto(d.localizacao, 200),
    servico: texto(d.servico, 500),
    responsavel: texto(d.responsavel, 200),
    status,
    dataExec: dataValida(d.dataExec) || (status === 'OK' ? hojeBR() : ''),
    obs: texto(d.obs, 500),
    criadoEm: dataValida(d.criadoEm) ? `${d.criadoEm}T12:00:00.000Z` : agora,
    criadoPor: quem,
    extra: Boolean(d.extra),
    atualizadoEm: agora,
    atualizadoPor: quem,
  };
}

export const GET = protegido(async function get(req) {
  const { banco, sessao } = await autenticar(req);
  if (!sessao) return erro('Faça login de novo.', 401);
  return json({ demandas: banco.demandas, hoje: hojeBR() });
});

export const POST = protegido(async function post(req) {
  const { sessao } = await autenticar(req);
  if (!sessao) return erro('Faça login de novo.', 401);
  const b = await corpo(req);
  const admin = sessao.perfil === 'admin';

  // o admin pode mandar várias de uma vez (importação); a equipe lança uma por vez
  const itens = admin && Array.isArray(b.itens) ? b.itens.slice(0, 1000) : [b];
  const novas = [];
  for (const item of itens) {
    const dados = admin ? item : { ...item, extra: true };
    if (!admin && !['OK', 'NÃO FEITO'].includes(dados.status)) dados.status = 'OK';
    const d = montarDemanda(dados, sessao.nome);
    if (!d.servico) return erro('Descreva o serviço.');
    if (!d.equipamento && !d.localizacao) return erro('Informe o equipamento ou a localização.');
    novas.push(d);
  }

  const r = await alterar((banco) => ({ banco: { ...banco, demandas: [...banco.demandas, ...novas] } }));
  if (r.erro) return erro(r.erro, r.status);
  return json({ ok: true, criadas: novas.length, demandas: novas });
});

export const PATCH = protegido(async function patch(req) {
  const { sessao } = await autenticar(req);
  if (!sessao) return erro('Faça login de novo.', 401);
  const b = await corpo(req);
  const admin = sessao.perfil === 'admin';

  if (b.status !== undefined && !STATUS.includes(b.status)) return erro('Status inválido.');
  if (!admin && b.status === 'NÃO FEITO' && !texto(b.obs)) return erro('Explique na observação por que não foi feito.');

  let atualizada;
  const r = await alterar((banco) => {
    const i = banco.demandas.findIndex((d) => d.id === b.id);
    if (i < 0) return { erro: 'Demanda não encontrada.', status: 404 };
    const d = { ...banco.demandas[i] };

    const camposEquipe = ['status', 'dataExec', 'responsavel', 'obs'];
    const camposAdmin = [...camposEquipe, 'projeto', 'equipamento', 'localizacao', 'servico'];
    for (const campo of admin ? camposAdmin : camposEquipe) {
      if (b[campo] === undefined) continue;
      if (campo === 'dataExec') d.dataExec = dataValida(b.dataExec);
      else if (campo === 'status') d.status = b.status;
      else d[campo] = texto(b[campo], campo === 'servico' || campo === 'obs' ? 500 : 200);
    }
    if (d.status === 'OK' && !d.dataExec) d.dataExec = hojeBR();
    if (d.status === 'PENDENTE' && b.dataExec === undefined) d.dataExec = '';
    d.atualizadoEm = new Date().toISOString();
    d.atualizadoPor = sessao.nome;

    const demandas = [...banco.demandas];
    demandas[i] = d;
    atualizada = d;
    return { banco: { ...banco, demandas } };
  });
  if (r.erro) return erro(r.erro, r.status);
  return json({ ok: true, demanda: atualizada });
});

export const DELETE = protegido(async function excluir(req) {
  const { sessao } = await autenticar(req);
  if (!sessao || sessao.perfil !== 'admin') return erro('Acesso restrito ao administrador.', 401);
  const id = new URL(req.url).searchParams.get('id');
  const r = await alterar((banco) => {
    const demandas = banco.demandas.filter((d) => d.id !== id);
    if (demandas.length === banco.demandas.length) return { erro: 'Demanda não encontrada.', status: 404 };
    return { banco: { ...banco, demandas } };
  });
  if (r.erro) return erro(r.erro, r.status);
  return json({ ok: true });
});
