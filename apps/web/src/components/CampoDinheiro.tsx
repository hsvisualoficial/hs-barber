'use client';

import { InputHTMLAttributes } from 'react';
import { dinheiro, dinheiroDe, valorDe } from '@/lib/formatos';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  valor: number;
  aoMudar: (valor: number) => void;
};

/** Campo de dinheiro para telas que guardam o número. */
export function CampoDinheiro({ valor, aoMudar, ...resto }: Props) {
  return (
    <input
      {...resto}
      type="text"
      inputMode="numeric"
      value={valor ? dinheiroDe(valor) : ''}
      placeholder="0,00"
      onChange={(e) => aoMudar(valorDe(dinheiro(e.target.value)) || 0)}
    />
  );
}
