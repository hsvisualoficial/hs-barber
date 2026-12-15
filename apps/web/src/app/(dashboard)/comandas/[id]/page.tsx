import { Comanda } from '@/components/comanda/Comanda';

export default function ComandaPage({ params }: { params: { id: string } }) {
  return <Comanda agendamento={params.id} />;
}
