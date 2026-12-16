'use client';

import { Lancamentos, type VisaoLancamentos } from './Lancamentos';

export type VisaoPagar = VisaoLancamentos;

export function Pagar() {
  return (
    <Lancamentos
      p={{
        rota: 'payables', titulo: 'Contas a pagar', aberto: 'A pagar', feito: 'Já pago', acao: 'Paguei', acaoFeita: 'pago',
        quem: 'Para quem vai pagar (opcional)', quemEx: 'Ex.: Imobiliária Silva',
        dica: 'Anote o que você precisa pagar: aluguel, luz, fornecedor, produtos… Marque “Todo mês” nas contas fixas e a próxima já aparece sozinha.',
        atrasado: 'Total atrasado', nada: 'Nenhuma conta a pagar agora ✓', nenhum: 'Nenhum pagamento ainda.', voltou: 'Voltou para “A pagar”.',
      }}
    />
  );
}
