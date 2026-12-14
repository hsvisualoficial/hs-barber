'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { limparSessao, obterSessao, sairDaSessao, Sessao } from './sessao';

/** Protege uma área do sistema. Confere de novo a cada troca de tela. */
export function useSessao(area: 'painel' | 'profissional') {
  const router = useRouter();
  const pathname = usePathname();
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [falhou, setFalhou] = useState(false);
  const entrada = area === 'painel' ? '/' : '/profissional';

  const conferir = useCallback(async () => {
    try {
      const atual = await obterSessao();
      setFalhou(false);
      if (!atual || atual.user.passwordProvisional) {
        limparSessao('usuario');
        setSessao(null);
        router.replace(entrada);
        return;
      }
      const profissional = atual.user.role === 'PROFESSIONAL';
      if (profissional !== (area === 'profissional')) {
        setSessao(null);
        router.replace(profissional ? '/profissional/meu-painel' : '/dashboard');
        return;
      }
      setSessao(atual);
    } catch {
      setFalhou(true);
    }
  }, [area, entrada, router]);

  useEffect(() => {
    conferir();
  }, [conferir, pathname]);

  const sair = useCallback(async () => {
    await sairDaSessao();
    router.replace(entrada);
  }, [entrada, router]);

  return { sessao, falhou, conferir, sair };
}
