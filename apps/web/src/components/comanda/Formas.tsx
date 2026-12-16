'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { chamar } from '@/components/cadastro/comum';
import type { Forma } from './Comanda';
import estilos from './Comanda.module.css';

/** Formas de pagamento: o que aparece na hora de cobrar. Configura-se uma vez, por isso mora no Financeiro. */
export function Formas() {
  const [formas, setFormas] = useState<Forma[]>([]);
  const [nome, setNome] = useState('');
  const [entra, setEntra] = useState(true);
  const [erro, setErro] = useState('');

  const carregar = useCallback(() => {
    chamar<Forma[]>('/api/comandas/forms?all=1').then(setFormas).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(carregar, [carregar]);

  const guardar = async (acao: () => Promise<unknown>) => {
    setErro('');
    try {
      await acao();
      carregar();
    } catch (e) {
      setErro((e as Error).message);
    }
  };

  return (
    <div className={estilos.pagina}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Link href="/financeiro" className={estilos.voltar} aria-label="Voltar">‹</Link>
        <h1>Formas de pagamento</h1>
      </div>
      {erro && <p className={estilos.erro} role="alert">{erro}</p>}
      <p className={estilos.aviso}>As formas que aparecem na hora de cobrar. Crie as suas, como Vale presente ou Parceria. As que não entram no caixa (assinatura, cortesia) não somam como dinheiro recebido.</p>
      <div className={estilos.formas}>
        {formas.map((f) => (
          <div className={estilos.forma} key={f.id} style={f.isActive ? undefined : { opacity: 0.6 }}>
            <span className={estilos.nome}><strong>{f.name}</strong><small>{f.entersCash ? 'Entra no caixa' : 'Não entra no caixa'}{f.isActive ? '' : ' · desligada'}</small></span>
            <button type="button" className={estilos.bt} onClick={() => guardar(() => chamar(`/api/comandas/forms/${f.id}`, { method: 'PUT', body: JSON.stringify({ isActive: !f.isActive }) }))}>
              {f.isActive ? 'Desligar' : 'Ligar'}
            </button>
          </div>
        ))}
      </div>
      <div className={estilos.novaForma}>
        <input value={nome} maxLength={30} placeholder="Nome da nova forma" aria-label="Nome da nova forma" onChange={(e) => setNome(e.target.value)} />
        <button type="button" className={estilos.bt} onClick={() => setEntra(!entra)} aria-pressed={entra}>{entra ? 'Entra no caixa' : 'Não entra no caixa'}</button>
        <button
          type="button"
          className={`${estilos.bt} ${estilos.ligado}`}
          disabled={nome.trim().length < 2}
          onClick={() => guardar(async () => { await chamar('/api/comandas/forms', { method: 'POST', body: JSON.stringify({ name: nome.trim(), kind: 'OTHER', entersCash: entra }) }); setNome(''); })}
        >
          Adicionar
        </button>
      </div>
    </div>
  );
}
