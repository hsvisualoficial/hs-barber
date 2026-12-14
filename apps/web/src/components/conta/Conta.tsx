'use client';

import { useCallback, useState } from 'react';
import { chamar, Gaveta, useDados } from '@/components/cadastro/comum';
import { hoje } from '@/components/agenda/datas';
import { Meus } from '@/components/dashboard/meus';
import { chamarComSessao, limparSessao, sairDaSessao } from '@/lib/sessao';
import base from '../clientes/Clientes.module.css';
import estilos from './Conta.module.css';

const DIAS: Record<string, string> = {
  MONDAY: 'Segunda',
  TUESDAY: 'Terça',
  WEDNESDAY: 'Quarta',
  THURSDAY: 'Quinta',
  FRIDAY: 'Sexta',
  SATURDAY: 'Sábado',
  SUNDAY: 'Domingo',
};

const VAZIA = { atual: '', nova: '', repetida: '' };

export function Conta() {
  const buscar = useCallback(() => chamar<Meus>(`/api/analytics/me?from=${hoje()}&to=${hoje()}`), []);
  const { dados, erro, carregar } = useDados(buscar);
  const [painel, setPainel] = useState<'horarios' | 'senha' | null>(null);
  const [senha, setSenha] = useState(VAZIA);
  const [erroSenha, setErroSenha] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const fechar = useCallback(() => setPainel(null), []);

  async function trocar() {
    if (senha.nova.length < 8) return setErroSenha('A nova senha precisa ter pelo menos 8 caracteres.');
    if (senha.nova !== senha.repetida) return setErroSenha('As duas senhas não são iguais.');
    setOcupado(true);
    setErroSenha('');
    try {
      // Sem o atalho "chamar": aqui o 401 quer dizer senha atual errada.
      const resposta = await chamarComSessao('usuario', '/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: senha.atual, newPassword: senha.nova }),
      });
      const json = await resposta.json().catch(() => null);
      if (!resposta.ok) {
        setErroSenha(json?.error?.message || 'Não deu certo. Tente de novo.');
        return;
      }
      // A troca encerra a sessão: entra de novo com a senha nova.
      limparSessao('usuario');
      window.location.href = '/';
    } catch {
      setErroSenha('Sem conexão. Verifique a internet e tente de novo.');
    } finally {
      setOcupado(false);
    }
  }

  async function sair() {
    await sairDaSessao();
    window.location.href = '/';
  }

  const campo = (chave: keyof typeof VAZIA, rotulo: string, completar: string) => (
    <label>
      {rotulo}
      <input type="password" value={senha[chave]} autoComplete={completar} onChange={(e) => setSenha({ ...senha, [chave]: e.target.value })} />
    </label>
  );

  return (
    <div className={`${base.pagina} ${estilos.conta}`}>
      <h1>Minha conta</h1>

      {erro && (
        <div className={base.falha} role="alert">
          <p>{erro}</p>
          <button type="button" className={base.secundario} onClick={carregar}>
            Tentar de novo
          </button>
        </div>
      )}

      <div className={estilos.quem}>
        <strong>{dados?.name ?? '…'}</strong>
        <span>{dados?.email}</span>
      </div>

      <button type="button" className={base.secundario} onClick={() => setPainel('horarios')} disabled={!dados}>
        Meus horários de trabalho
      </button>
      <button
        type="button"
        className={base.secundario}
        onClick={() => {
          setSenha(VAZIA);
          setErroSenha('');
          setPainel('senha');
        }}
      >
        Trocar minha senha
      </button>
      <button type="button" className={base.secundario} onClick={sair}>
        Sair
      </button>

      {painel === 'horarios' && dados && (
        <Gaveta titulo="Meus horários" erro="" ocupado={false} aoFechar={fechar} aoSalvar={fechar} semRodape>
          <ul className={estilos.semana}>
            {dados.hours.map((h) => (
              <li key={h.day}>
                <span>{DIAS[h.day]}</span>
                <span>{h.open ? `${h.startTime} às ${h.endTime}` : 'Folga'}</span>
              </li>
            ))}
          </ul>
          <button type="button" className={base.secundario} onClick={fechar}>
            Fechar
          </button>
        </Gaveta>
      )}

      {painel === 'senha' && (
        <Gaveta titulo="Trocar minha senha" erro={erroSenha} ocupado={ocupado} aoFechar={fechar} aoSalvar={trocar}>
          {campo('atual', 'Senha atual', 'current-password')}
          {campo('nova', 'Senha nova', 'new-password')}
          {campo('repetida', 'Repita a senha nova', 'new-password')}
        </Gaveta>
      )}
    </div>
  );
}
