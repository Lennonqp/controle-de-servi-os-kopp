import { get, put, BlobPreconditionFailedError } from '@vercel/blob';
import crypto from 'node:crypto';

const ARQUIVO = 'banco/banco.json';

export const STATUS = ['PENDENTE', 'OK', 'NÃO FEITO'];

// ---------- banco (um JSON só no Blob privado, com controle de concorrência por ETag) ----------

async function lerBanco() {
  const r = await get(ARQUIVO, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200) return { banco: null, etag: null };
  const texto = await new Response(r.stream).text();
  return { banco: JSON.parse(texto), etag: r.blob.etag };
}

async function gravarBanco(banco, etag) {
  const opcoes = {
    access: 'private',
    contentType: 'application/json',
    addRandomSuffix: false,
    cacheControlMaxAge: 60,
  };
  if (etag) {
    opcoes.allowOverwrite = true;
    opcoes.ifMatch = etag;
  }
  await put(ARQUIVO, JSON.stringify(banco), opcoes);
}

export async function carregar() {
  const { banco } = await lerBanco();
  return banco;
}

// Lê, aplica a alteração e grava. Se outra pessoa gravou no meio, tenta de novo.
export async function alterar(fn) {
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    const { banco, etag } = await lerBanco();
    const resultado = await fn(banco);
    if (resultado && resultado.erro) return resultado;
    try {
      await gravarBanco(resultado.banco, etag);
      return resultado;
    } catch (e) {
      const conflito =
        e instanceof BlobPreconditionFailedError ||
        /already exists|precondition/i.test(String(e && e.message));
      if (!conflito) throw e;
      await new Promise((ok) => setTimeout(ok, 150 + Math.random() * 300));
    }
  }
  return { erro: 'O sistema está ocupado, tente de novo em instantes.', status: 503 };
}

// ---------- senhas e sessão ----------

export function gerarHash(senha) {
  const sal = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(senha, sal, 64).toString('hex');
  return `${sal}:${hash}`;
}

export function conferirSenha(senha, guardado) {
  if (!guardado || typeof senha !== 'string') return false;
  const [sal, hash] = guardado.split(':');
  const teste = crypto.scryptSync(senha, sal, 64);
  const original = Buffer.from(hash, 'hex');
  return original.length === teste.length && crypto.timingSafeEqual(original, teste);
}

function assinar(texto, segredo) {
  return crypto.createHmac('sha256', segredo).update(texto).digest('base64url');
}

export function criarCookie(config, perfil, nome) {
  const dias = perfil === 'admin' ? 7 : 30;
  const dados = {
    p: perfil,
    n: nome || '',
    v: perfil === 'admin' ? config.versaoAdmin : config.versaoEquipe,
    e: Date.now() + dias * 86400000,
  };
  const corpo = Buffer.from(JSON.stringify(dados)).toString('base64url');
  const token = `${corpo}.${assinar(corpo, config.segredo)}`;
  return `sessao=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${dias * 86400}`;
}

export const COOKIE_SAIR = 'sessao=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';

export function lerSessao(req, config) {
  if (!config) return null;
  const cookies = req.headers.get('cookie') || '';
  const m = cookies.match(/(?:^|;\s*)sessao=([^;]+)/);
  if (!m) return null;
  const [corpo, assinatura] = m[1].split('.');
  if (!corpo || !assinatura) return null;
  const esperado = assinar(corpo, config.segredo);
  if (esperado.length !== assinatura.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(assinatura))) return null;
  let dados;
  try {
    dados = JSON.parse(Buffer.from(corpo, 'base64url').toString());
  } catch {
    return null;
  }
  if (!dados || dados.e < Date.now()) return null;
  const versao = dados.p === 'admin' ? config.versaoAdmin : config.versaoEquipe;
  if (dados.v !== versao) return null;
  return { perfil: dados.p, nome: dados.n };
}

// ---------- utilidades ----------

export function json(dados, status = 200, cabecalhos = {}) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cabecalhos },
  });
}

export function erro(mensagem, status = 400) {
  return json({ erro: mensagem }, status);
}

export async function corpo(req) {
  try {
    return await req.json();
  } catch {
    return {};
  }
}

export function texto(v, max = 300) {
  return String(v ?? '').trim().slice(0, max);
}

export function dataValida(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
}

export function hojeBR() {
  // data de hoje no fuso de Brasília, no formato AAAA-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

export function novoId() {
  return crypto.randomBytes(8).toString('hex');
}

export function configPublica(config) {
  return {
    membros: config.membros || [],
    projetos: config.projetos || [],
    equipeConfigurada: Boolean(config.senhaEquipe),
  };
}
