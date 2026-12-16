'use client';

import { Lancamentos, type VisaoLancamentos } from './Lancamentos';

export type VisaoReceber = VisaoLancamentos;

export function Receber() {
  return (
    <Lancamentos
      p={{
        rota: 'receivables', titulo: 'Contas a receber', aberto: 'A receber', feito: 'Já recebido', acao: 'Recebi', acaoFeita: 'recebido',
        quem: 'Quem vai pagar (opcional)', quemEx: 'Ex.: Marcos',
        dica: 'Anote o que vai cair e não é de uma venda da comanda (parceria, aluguel de cadeira, convênio…).',
        atrasado: 'Total atrasado', nada: 'Nada a receber agora ✓', nenhum: 'Nenhum recebimento ainda.', voltou: 'Voltou para “A receber”.',
      }}
    />
  );
}
