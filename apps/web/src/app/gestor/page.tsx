import { redirect } from 'next/navigation';

// A entrada é uma só; este endereço antigo continua funcionando.
export default function PaginaGestor() {
  redirect('/');
}
