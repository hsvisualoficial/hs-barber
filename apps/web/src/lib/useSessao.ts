'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { limparSessao, obterSessao, sairDaSessao, Sessao } from './sessao';

/** Protege o painel. Confere de novo a cada troca de tela. */
export function useSessao() {
  const router = useRouter();
  const pathname = usePathname();
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [falhou, setFalhou] = useState(false);

  const conferir = useCallback(async () => {
    try {
      const atual = await obterSessao();
      setFalhou(false);
      if (!atual || atual.user.passwordProvisional) {
        limparSessao('usuario');
        setSessao(null);
        router.replace('/');
        return;
      }
      setSessao(atual);
    } catch {
      setFalhou(true);
    }
  }, [router]);

  useEffect(() => {
    conferir();
  }, [conferir, pathname]);

  const sair = useCallback(async () => {
    await sairDaSessao();
    router.replace('/');
  }, [router]);

  return { sessao, falhou, conferir, sair };
}
