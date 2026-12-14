'use client';

import { Clientes } from '@/components/clientes/Clientes';
import { ClientesColaborador } from '@/components/clientes/ClientesColaborador';
import { usePapel } from '@/lib/papel';

export default function ClientesPage() {
  return usePapel().colaborador ? <ClientesColaborador /> : <Clientes />;
}
