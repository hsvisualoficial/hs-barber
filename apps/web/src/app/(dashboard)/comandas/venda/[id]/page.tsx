import { Comanda } from '@/components/comanda/Comanda';

export default function VendaRapidaPage({ params }: { params: { id: string } }) {
  return <Comanda venda={params.id} />;
}
