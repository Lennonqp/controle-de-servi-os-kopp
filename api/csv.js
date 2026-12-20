import { protegido, carregar, lerSessao, erro } from './_lib.js';

const CABECALHO = ['PROJETO', 'DATA EXEC.', 'EQUIPAMENTO', 'LOCALIZAÇÃO', 'SERVIÇO', 'RESPONSÁVEL', 'ESTATUS', 'OBS:'];

function celula(v) {
  const s = String(v ?? '');
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function dataBR(iso) {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

export const GET = protegido(async function get(req) {
  const banco = await carregar();
  const sessao = banco && lerSessao(req, banco.config);
  if (!sessao || sessao.perfil !== 'admin') return erro('Acesso restrito ao administrador.', 401);

  const p = new URL(req.url).searchParams;
  const de = p.get('de') || '';
  const ate = p.get('ate') || '';
  const status = p.get('status') || '';
  const projeto = p.get('projeto') || '';
  const busca = (p.get('busca') || '').toLowerCase();

  const linhas = banco.demandas
    .filter((d) => {
      const ref = d.dataExec || d.criadoEm.slice(0, 10);
      if (de && ref < de) return false;
      if (ate && ref > ate) return false;
      if (status && d.status !== status) return false;
      if (projeto && d.projeto !== projeto) return false;
      if (busca) {
        const tudo = `${d.projeto} ${d.equipamento} ${d.localizacao} ${d.servico} ${d.responsavel} ${d.obs}`.toLowerCase();
        if (!tudo.includes(busca)) return false;
      }
      return true;
    })
    .sort((a, b) => (a.dataExec || '9999').localeCompare(b.dataExec || '9999') || a.criadoEm.localeCompare(b.criadoEm))
    .map((d) => [d.projeto, dataBR(d.dataExec), d.equipamento, d.localizacao, d.servico, d.responsavel, d.status, d.obs]);

  // separador ";" e BOM para o Excel em português abrir com acentos e colunas certas
  const conteudo = '\uFEFF' + [CABECALHO, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n') + '\r\n';
  const nome = `servicos_${(de || 'inicio').replace(/-/g, '')}_${(ate || 'hoje').replace(/-/g, '')}.csv`;

  return new Response(conteudo, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${nome}"`,
      'cache-control': 'no-store',
    },
  });
});
