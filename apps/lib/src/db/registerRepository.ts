import { dataProvider, type DataProvider } from './dataProvider.js';

// Devolve uma fábrica: cada chamada cria o repositório sobre o cliente vigente,
// que muda depois de um disconnect.
export function registerRepository<T>(
  name: string,
  implementations: Partial<Record<DataProvider, new () => T>>,
  provider: DataProvider = dataProvider,
): () => T {
  const Implementation = implementations[provider];
  if (!Implementation) {
    throw new Error(
      `DATA_PROVIDER "${provider}" ainda não tem implementação de ${name}.`,
    );
  }

  return () => new Implementation();
}
