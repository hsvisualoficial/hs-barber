'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { figtree } from '@/lib/fontes';
import { usePathname } from 'next/navigation';
import { Aguarde } from '@/components/auth/Aguarde';
import { useSessao } from '@/lib/useSessao';
import { chamarComSessao } from '@/lib/sessao';
import { MUDOU } from '@/components/estabelecimento/Estabelecimento';
import estilos from './layout.module.css';

const navigation = [
  { name: 'Dashboard', href: '/dashboard' },
  { name: 'Agenda', href: '/agenda' },
  { name: 'Clientes', href: '/clientes' },
  { name: 'Equipe', href: '/equipe' },
  { name: 'Serviços', href: '/servicos' },
  { name: 'Lista de Espera', href: '/lista-espera' },
  { name: 'Fidelidade', href: '/fidelidade' },
  { name: 'Estoque', href: '/estoque' },
  { name: 'Financeiro', href: '/financeiro' },
  { name: 'Marketing', href: '/marketing' },
  { name: 'Automação', href: '/automacao' },
  { name: 'WhatsApp', href: '/whatsapp' },
  { name: 'Analíticos', href: '/analiticos' },
  { name: 'Notificações', href: '/notificacoes' },
  { name: 'Meu estabelecimento', href: '/estabelecimento' },
];

const bottomBarItems = [
  { name: 'Início', href: '/dashboard' },
  { name: 'Agenda', href: '/agenda' },
  { name: 'Clientes', href: '/clientes' },
  { name: 'Financeiro', href: '/financeiro' },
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
  const { sessao, falhou, conferir, sair } = useSessao('painel');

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

  if (!sessao) return <Aguarde falhou={falhou} tentar={conferir} />;

  const ativo = (href: string) => pathname === href || pathname.startsWith(href + '/');
  const visivel = (item: { href: string }) => dono || item.href !== '/estabelecimento';
  const nome = marca?.nome ?? sessao.business.name;
  const emMais = moreItems.some((item) => ativo(item.href));

  return (
    <div className={`${figtree.className} ${estilos.fundo}`}>
      <aside className={estilos.lateral}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/auth/logo.png" alt="HS Barber" />
        {navigation.filter(visivel).map((item) => (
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
          <div className={estilos.quem}>
            <span className="truncate max-w-xs">{nome}</span>
            <button type="button" className={estilos.sair} onClick={sair}>Sair</button>
          </div>
        </header>
        <main className={estilos.principal}>{children}</main>
      </div>

      <div className={estilos.rodape}>
        <nav aria-label="Navegação principal">
          {bottomBarItems.map((item) => (
            <Link key={item.href} href={item.href} onClick={() => setMoreOpen(false)} className={`${estilos.aba} ${!moreOpen && ativo(item.href) ? estilos.ativo : ''}`}>
              {item.name}
            </Link>
          ))}
          <button type="button" onClick={() => setMoreOpen((v) => !v)} className={`${estilos.aba} ${moreOpen || emMais ? estilos.ativo : ''}`} aria-expanded={moreOpen}>
            Mais
          </button>
        </nav>
      </div>

      {moreOpen && (
        <div className={estilos.mais}>
          <header>
            <h2>{nome}</h2>
            <button type="button" className={estilos.fechar} onClick={() => setMoreOpen(false)}>Fechar</button>
          </header>
          <div className={estilos.grade}>
            {moreItems.filter(visivel).map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setMoreOpen(false)} className={ativo(item.href) ? estilos.ativo : undefined}>
                {item.name}
              </Link>
            ))}
          </div>
          <div className={estilos.pe}>
            <button type="button" className={estilos.sair} onClick={sair}>Sair</button>
          </div>
        </div>
      )}
    </div>
  );
}
