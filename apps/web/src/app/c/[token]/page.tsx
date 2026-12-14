'use client';

/** Página que o cliente abre pelo link do WhatsApp. Não precisa de senha. */
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { figtree } from '@/lib/fontes';
import estilos from './page.module.css';

interface Horario {
  business: string;
  client: string;
  service: string;
  professional: string;
  date: string;
  time: string;
  status: string;
  open: boolean;
}

export default function Confirmar() {
  const { token } = useParams<{ token: string }>();
  const [horario, setHorario] = useState<Horario | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [cancelar, setCancelar] = useState(false);

  const chamar = useCallback(
    async (action?: 'confirm' | 'cancel') => {
      setOcupado(true);
      setErro('');
      try {
        const r = await fetch(`/api/public/confirm/${encodeURIComponent(token)}`, {
          method: action ? 'POST' : 'GET',
          headers: { 'Content-Type': 'application/json' },
          body: action ? JSON.stringify({ action }) : undefined,
          cache: 'no-store',
        });
        const json = await r.json().catch(() => null);
        if (!r.ok || !json?.success) throw new Error(json?.error?.message || 'Não deu certo. Tente de novo.');
        setHorario(json.data);
        setCancelar(false);
      } catch (e) {
        setErro((e as Error).message);
      } finally {
        setOcupado(false);
      }
    },
    [token]
  );

  useEffect(() => {
    chamar();
  }, [chamar]);

  return (
    <main className={`${estilos.tela} ${figtree.className}`}>
      <div className={estilos.cartao}>
        {!horario && !erro && <p className={estilos.fraco}>Carregando…</p>}
        {horario && (
          <>
            <div>
              <h1>{horario.business}</h1>
              <p className={estilos.fraco}>Olá, {horario.client}! Este é o seu horário:</p>
            </div>
            <p className={estilos.quando}>
              {horario.date} às {horario.time}
            </p>
            <p>
              {horario.service} com {horario.professional}
            </p>
            {horario.status === 'CONFIRMED' && <p className={estilos.bom}>Presença confirmada. Até lá!</p>}
            {horario.status === 'CANCELLED' && <p className={estilos.ruim}>Este horário foi cancelado.</p>}
            {horario.open &&
              (cancelar ? (
                <>
                  <p>Cancelar mesmo este horário?</p>
                  <div className={estilos.botoes}>
                    <button type="button" onClick={() => setCancelar(false)}>
                      Voltar
                    </button>
                    <button type="button" className={estilos.principal} disabled={ocupado} onClick={() => chamar('cancel')}>
                      Sim, cancelar
                    </button>
                  </div>
                </>
              ) : (
                <div className={estilos.botoes}>
                  <button type="button" disabled={ocupado} onClick={() => setCancelar(true)}>
                    Cancelar
                  </button>
                  {horario.status !== 'CONFIRMED' && (
                    <button type="button" className={estilos.principal} disabled={ocupado} onClick={() => chamar('confirm')}>
                      Confirmar
                    </button>
                  )}
                </div>
              ))}
          </>
        )}
        {erro && (
          <p className={estilos.ruim} role="alert">
            {erro}
          </p>
        )}
      </div>
    </main>
  );
}
