/** Tela mostrada enquanto o acesso é conferido. */
export function Aguarde({ falhou, tentar }: { falhou: boolean; tentar: () => void }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-brand-bg text-brand-muted text-sm px-6 text-center">
      {falhou ? (
        <>
          <p>Não consegui falar com o servidor. Confira sua internet.</p>
          <button type="button" onClick={tentar} className="min-h-[44px] px-6 rounded-full bg-brand-dark text-white font-medium">
            Tentar de novo
          </button>
        </>
      ) : (
        <p>Carregando...</p>
      )}
    </div>
  );
}
