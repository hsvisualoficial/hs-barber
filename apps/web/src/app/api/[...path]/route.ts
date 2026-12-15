import type { NextRequest } from 'next/server';

// Ligação entre o site e o servidor: tudo que chega em /api/... é repassado.
const API_URL =
  process.env.API_URL || 'https://apps-hs-barber-api.yavpnh.easypanel.host';

export const dynamic = 'force-dynamic';

async function repassar(req: NextRequest) {
  const headers = new Headers();
  for (const nome of ['authorization', 'content-type', 'accept', 'x-forwarded-for', 'user-agent']) {
    const valor = req.headers.get(nome);
    if (valor) headers.set(nome, valor);
  }

  // O endereço de quem acessou, para o limite do link de agendamento ser por visitante.
  const visitante = req.headers.get('x-forwarded-for')?.split(',')[0].trim();
  if (visitante) headers.set('x-cliente-ip', visitante);

  const temCorpo = req.method !== 'GET' && req.method !== 'HEAD';

  try {
    const resposta = await fetch(`${API_URL}${req.nextUrl.pathname}${req.nextUrl.search}`, {
      method: req.method,
      headers,
      body: temCorpo ? await req.arrayBuffer() : undefined,
      cache: 'no-store',
      redirect: 'manual',
    });

    const saida = new Headers();
    const tipo = resposta.headers.get('content-type');
    if (tipo) saida.set('content-type', tipo);
    saida.set('cache-control', 'no-store');

    const semCorpo = resposta.status === 204 || resposta.status === 304;
    return new Response(semCorpo ? null : await resposta.arrayBuffer(), {
      status: resposta.status,
      headers: saida,
    });
  } catch {
    return Response.json(
      { success: false, error: { code: 'API_OFFLINE', message: 'Servidor fora do ar. Tente em instantes.' } },
      { status: 502 }
    );
  }
}

export const GET = repassar;
export const POST = repassar;
export const PUT = repassar;
export const PATCH = repassar;
export const DELETE = repassar;
