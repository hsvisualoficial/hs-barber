'use client';

import { useState } from 'react';
import { CampoDinheiro } from '@/components/CampoDinheiro';
import { Foto, reduzirFoto } from '@/components/clientes/Clientes';
import base from '../clientes/Clientes.module.css';
import estilos from './cadastro.module.css';
import { chamar } from './comum';

/**
 * Cria um serviço na hora, sem sair da tela em que a pessoa está.
 * Quem chama recebe o serviço criado para marcá-lo no profissional.
 */
export function NovoServico(props: { aoCriar: (servico: { id: string; name: string }) => void | Promise<void> }) {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState('');
  const [preco, setPreco] = useState(0);
  const [duracao, setDuracao] = useState('30');
  const [foto, setFoto] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const limpar = () => {
    setAberto(false);
    setNome('');
    setPreco(0);
    setDuracao('30');
    setFoto(null);
    setErro('');
  };

  async function escolherFoto(arquivo: File | undefined) {
    if (!arquivo) return;
    try {
      setFoto(await reduzirFoto(arquivo));
      setErro('');
    } catch {
      setErro('Não consegui abrir essa imagem. Tente uma foto JPG ou PNG.');
    }
  }

  async function criar() {
    const minutos = Number(duracao);
    if (nome.trim().length < 2) return setErro('Escreva o nome do serviço.');
    if (!Number.isInteger(minutos) || minutos < 5 || minutos > 480) return setErro('A duração vai de 5 a 480 minutos.');
    setOcupado(true);
    setErro('');
    try {
      const criado = await chamar<{ id: string; name: string }>('/api/services', {
        method: 'POST',
        body: JSON.stringify({ name: nome.trim(), duration: minutos, price: preco, ...(foto && { photo: foto }) }),
      });
      await props.aoCriar(criado);
      limpar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  if (!aberto) {
    return (
      <button type="button" className={base.secundario} onClick={() => setAberto(true)}>
        + Novo serviço
      </button>
    );
  }

  return (
    <fieldset className={estilos.novoServico}>
      <legend>Novo serviço</legend>
      <div className={base.linhaFoto}>
        <Foto nome={nome || 'Serviço'} foto={foto} grande />
        <div>
          <label className={base.secundario}>
            {foto ? 'Trocar foto' : 'Adicionar foto'}
            <input type="file" accept="image/*" hidden onChange={(e) => { escolherFoto(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </div>
      </div>
      <label>
        Nome do serviço
        <input value={nome} maxLength={100} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Tintura" autoComplete="off" />
      </label>
      <div className={estilos.par}>
        <label>
          Preço
          <CampoDinheiro valor={preco} aoMudar={setPreco} aria-label="Preço do serviço" />
        </label>
        <label>
          Duração (min)
          <input inputMode="numeric" value={duracao} maxLength={3} onChange={(e) => setDuracao(e.target.value.replace(/\D/g, ''))} autoComplete="off" />
        </label>
      </div>
      {erro && <p className={estilos.erroServico} role="alert">{erro}</p>}
      <div className={estilos.par}>
        <button type="button" className={base.secundario} onClick={limpar} disabled={ocupado}>Cancelar</button>
        <button type="button" className={base.primario} onClick={criar} disabled={ocupado}>{ocupado ? 'Criando…' : 'Criar e marcar'}</button>
      </div>
    </fieldset>
  );
}
