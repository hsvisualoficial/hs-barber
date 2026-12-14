'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Figtree } from 'next/font/google';
import { usePathname } from 'next/navigation';
import { Aguarde } from '@/components/auth/Aguarde';
import { useSessao } from '@/lib/useSessao';
import estilos from './layout.module.css';

const figtree = Figtree({ subsets: ['latin'], weight: ['400', '600', '700'] });

const navigation = [
  { name: 'Dashboard', href: '/dashboard' },
  { name: 'Agenda', href: '/agenda' },
  { name: 'Clientes', href: '/clientes' },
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
  { name: 'Meu Perfil', href: '/perfil' },
  { name: 'Configurações', href: '/configuracoes' },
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

  if (!sessao) return <Aguarde falhou={falhou} tentar={conferir} />;

  const ativo = (href: string) => pathname === href || pathname.startsWith(href + '/');
  const emMais = moreItems.some((item) => ativo(item.href));

  return (
    <div className={`${figtree.className} ${estilos.fundo}`}>
      <aside className={estilos.lateral}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/auth/logo.png" alt="HS Barber" />
        {navigation.map((item) => (
          <Link key={item.href} href={item.href} className={`${estilos.item} ${ativo(item.href) ? estilos.ativo : ''}`} aria-current={ativo(item.href) ? 'page' : undefined}>
            {item.name}
          </Link>
        ))}
      </aside>

      <div className={estilos.coluna}>
        <header className={estilos.topo}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/auth/logo.png" alt="HS Barber" />
          <div className={estilos.quem}>
            <span className="truncate max-w-xs">{sessao.business.name}</span>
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
            <h2>{sessao.business.name}</h2>
            <button type="button" className={estilos.fechar} onClick={() => setMoreOpen(false)}>Fechar</button>
          </header>
          <div className={estilos.grade}>
            {moreItems.map((item) => (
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
