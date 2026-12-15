'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Foto } from '@/components/clientes/Clientes';
import { Escolhas, Gaveta, chamar } from '@/components/cadastro/comum';
import estilos from './VendaRapida.module.css';

interface ClienteBusca { id: string; name: string; phone: string }
interface Membro { id: string; name: string; isActive: boolean }

/** Venda rápida: abre a conta na hora, sem horário na agenda. Cliente é opcional. */
export function VendaRapida({ aoFechar, colaborador }: { aoFechar: () => void; colaborador: boolean }) {
  const router = useRouter();
  const [busca, setBusca] = useState('');
  const [achados, setAchados] = useState<ClienteBusca[]>([]);
  const [cliente, setCliente] = useState<ClienteBusca | null>(null);
  const [nome, setNome] = useState('');
  const [equipe, setEquipe] = useState<Membro[]>([]);
  const [quem, setQuem] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (colaborador) return;
    chamar<Membro[]>('/api/team')
      .then((m) => setEquipe(m.filter((x) => x.isActive)))
      .catch(() => setEquipe([]));
  }, [colaborador]);

  useEffect(() => {
    const termo = busca.trim();
    if (termo.length < 2) {
      setAchados([]);
      return;
    }
    const espera = setTimeout(() => {
      chamar<ClienteBusca[]>(`/api/clients?page=1&limit=6&search=${encodeURIComponent(termo)}`)
        .then((l) => setAchados(l.filter((c) => c.phone !== 'avulso')))
        .catch(() => setAchados([]));
    }, 250);
    return () => clearTimeout(espera);
  }, [busca]);

  async function abrir() {
    setOcupado(true);
    setErro('');
    try {
      const v = await chamar<{ id: string }>('/api/comandas/quick', {
        method: 'POST',
        body: JSON.stringify({
          ...(cliente ? { clientId: cliente.id } : nome.trim() ? { customerName: nome.trim() } : {}),
          ...(quem ? { professionalId: quem } : {}),
        }),
      });
      router.push(`/comandas/venda/${v.id}`);
    } catch (e) {
      setErro((e as Error).message);
      setOcupado(false);
    }
  }

  return (
    <Gaveta titulo="Venda rápida" erro={erro} ocupado={ocupado} aoFechar={aoFechar} aoSalvar={abrir} salvar="Abrir a conta">
      <p className={estilos.dica}>Para quem chegou sem horário marcado. Você escolhe o que vendeu e já recebe.</p>
      {cliente ? (
        <div className={estilos.escolhido}>
          <Foto nome={cliente.name} />
          <strong>{cliente.name}</strong>
          <button type="button" onClick={() => setCliente(null)}>Trocar</button>
        </div>
      ) : (
        <>
          <label>
            Cliente (opcional)
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar pelo nome ou telefone" autoComplete="off" />
          </label>
          {!!achados.length && (
            <div className={estilos.lista}>
              {achados.map((c) => (
                <button type="button" key={c.id} onClick={() => { setCliente(c); setBusca(''); setAchados([]); }}>
                  <Foto nome={c.name} />
                  <span>{c.name}</span>
                </button>
              ))}
            </div>
          )}
          <label>
            Ou só o nome (opcional)
            <input value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} placeholder="Deixe em branco para cliente avulso" autoComplete="off" />
          </label>
        </>
      )}
      {!colaborador && equipe.length > 1 && (
        <Escolhas
          titulo="Quem está vendendo?"
          opcoes={equipe.map((m) => ({ id: m.id, nome: m.name.split(' ')[0] }))}
          colunas={3}
          marcadas={quem ? [quem] : []}
          aoTocar={(id) => setQuem(quem === id ? '' : id)}
        />
      )}
      {!colaborador && equipe.length > 1 && <p className={estilos.dica}>A comissão vai para quem você escolher. Sem escolha, fica com você.</p>}
    </Gaveta>
  );
}
