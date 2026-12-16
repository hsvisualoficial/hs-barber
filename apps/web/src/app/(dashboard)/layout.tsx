'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { figtree } from '@/lib/fontes';
import { usePathname, useRouter } from 'next/navigation';
import { Papel } from '@/lib/papel';
import { Aguarde } from '@/components/auth/Aguarde';
import { useSessao } from '@/lib/useSessao';
import { chamarComSessao } from '@/lib/sessao';
import { MUDOU } from '@/components/estabelecimento/Estabelecimento';
import { Sino } from '@/components/dashboard/Sino';
import estilos from './layout.module.css';

// Lista de Espera, Fidelidade, Marketing e Automação voltam ao menu quando estiverem ligadas ao sistema.
const navigation = [
  { name: 'Dashboard', href: '/dashboard' },
  { name: 'Agenda', href: '/agenda' },
  { name: 'Pagamentos', href: '/comandas' },
  { name: 'Clientes', href: '/clientes' },
  { name: 'Equipe', href: '/equipe' },
  { name: 'Serviços', href: '/servicos' },
  { name: 'Estoque', href: '/estoque' },
  { name: 'Financeiro', href: '/financeiro' },
  { name: 'WhatsApp', href: '/whatsapp' },
  { name: 'Analíticos', href: '/analiticos' },
  { name: 'Notificações', href: '/notificacoes' },
  { name: 'Meu estabelecimento', href: '/estabelecimento' },
];

const bottomBarItems = [
  { name: 'Início', href: '/dashboard' },
  { name: 'Agenda', href: '/agenda' },
  { name: 'Pagamentos', href: '/comandas' },
  { name: 'Clientes', href: '/clientes' },
];

// O colaborador tem só o que é dele, tudo na barra de baixo.
const itensColaborador = [
  { name: 'Início', href: '/dashboard' },
  { name: 'Agenda', href: '/agenda' },
  { name: 'Clientes', href: '/clientes' },
  { name: 'Minha conta', href: '/conta' },
];

const bottomBarHrefs = new Set(bottomBarItems.map((item) => item.href));
const moreItems = navigation.filter((item) => !bottomBarHrefs.has(item.href));

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const { sessao, falhou, conferir, sair } = useSessao();
  const router = useRouter();

  const dono = sessao?.user.role === 'OWNER' || sessao?.user.role === 'ADMIN';
  const [marca, setMarca] = useState<{ nome: string; logo: string | null } | null>(null);

  useEffect(() => {
    if (!dono) return;
    chamarComSessao('usuario', '/api/business/profile')
      .then((r) => r.json())
      .then((j) => j?.success && setMarca({ nome: j.data.nome, logo: j.data.logo }))
      .catch(() => {});
    const mudou = (e: Event) => setMarca((e as CustomEvent).detail);
    window.addEventListener(MUDOU, mudou);
    return () => window.removeEventListener(MUDOU, mudou);
  }, [dono]);

  // Caixa, comissões, contas a receber e formas de pagamento moram no Financeiro, mesmo com o endereço /comandas/…
  const doFinanceiro = /^\/comandas\/(caixa|comissoes|receber|pagar|fluxo|formas)(\/|$)/.test(pathname);
  const ativo = (href: string) => {
    if (href === '/comandas') return !doFinanceiro && (pathname === href || pathname.startsWith(href + '/'));
    if (href === '/financeiro') return doFinanceiro || pathname === href || pathname.startsWith(href + '/');
    return pathname === href || pathname.startsWith(href + '/');
  };
  const colaborador = !!sessao && !dono;
  // O servidor já recusa; aqui é só para não mostrar uma tela vazia.
  // A tela de cobrança (/comandas/<horário>) também é do colaborador.
  const fora = colaborador && !itensColaborador.some((item) => ativo(item.href)) && !pathname.startsWith('/comandas/');
  useEffect(() => {
    if (fora) router.replace('/dashboard');
  }, [fora, router]);

  if (!sessao || fora) return <Aguarde falhou={falhou} tentar={conferir} />;

  const visivel = (item: { href: string }) => dono || item.href !== '/estabelecimento';
  const nome = marca?.nome ?? sessao.business.name;
  const emMais = moreItems.some((item) => ativo(item.href));
  const lateral = colaborador ? itensColaborador : navigation.filter(visivel);
  const barra = colaborador ? itensColaborador : bottomBarItems;

  return (
    <div className={`${figtree.className} ${estilos.fundo}`}>
      <aside className={estilos.lateral}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/auth/logo.png" alt="HS Barber" />
        {lateral.map((item) => (
          <Link key={item.href} href={item.href} className={`${estilos.item} ${ativo(item.href) ? estilos.ativo : ''}`} aria-current={ativo(item.href) ? 'page' : undefined}>
            {item.name}
          </Link>
        ))}
      </aside>

      <div className={estilos.coluna}>
        <header className={estilos.topo}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/auth/logo.png" alt="HS Barber" />
          {marca?.logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={estilos.marca} src={marca.logo} alt={`Logo de ${nome}`} />
          )}
          <Sino colaborador={colaborador} />
          <div className={estilos.quem}>
            <span className="truncate max-w-xs">{nome}</span>
            <button type="button" className={estilos.sair} onClick={sair}>Sair</button>
          </div>
        </header>
        <main className={estilos.principal}>
          <Papel.Provider value={{ colaborador }}>{children}</Papel.Provider>
        </main>
      </div>

      <div className={estilos.rodape}>
        <nav aria-label="Navegação principal" className={colaborador ? estilos.quatro : undefined}>
          {barra.map((item) => (
            <Link key={item.href} href={item.href} onClick={() => setMoreOpen(false)} className={`${estilos.aba} ${!moreOpen && ativo(item.href) ? estilos.ativo : ''}`}>
              {item.name}
            </Link>
          ))}
          {!colaborador && (
            <button type="button" onClick={() => setMoreOpen((v) => !v)} className={`${estilos.aba} ${moreOpen || emMais ? estilos.ativo : ''}`} aria-expanded={moreOpen}>
              Mais
            </button>
          )}
        </nav>
      </div>

      {moreOpen && (
        <div className={estilos.mais}>
          <header>
            <h2>{nome}</h2>
            <button type="button" className={estilos.sair} onClick={sair}>Sair</button>
          </header>
          <div className={estilos.grade}>
            {moreItems.filter(visivel).map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setMoreOpen(false)} className={ativo(item.href) ? estilos.ativo : undefined}>
                {item.name}
              </Link>
            ))}
          </div>
          <div className={estilos.pe}>
            <button type="button" className={estilos.fechar} onClick={() => setMoreOpen(false)}>Voltar</button>
          </div>
        </div>
      )}
    </div>
  );
}
