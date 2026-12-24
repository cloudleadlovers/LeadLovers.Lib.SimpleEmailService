export const DATA_PROVIDERS = ['sqlserver', 'postgres'] as const;

export type DataProvider = (typeof DATA_PROVIDERS)[number];

export function parseDataProvider(value?: string): DataProvider {
  if (!value) return 'sqlserver';

  const provider = DATA_PROVIDERS.find((x) => x === value);
  if (!provider) {
    throw new Error(
      `DATA_PROVIDER inválido: "${value}". Valores aceitos: ${DATA_PROVIDERS.join(
        ', ',
      )}.`,
    );
  }

  return provider;
}

// Única leitura da flag: acontece no boot, quando a lib é importada.
export const dataProvider = parseDataProvider(process.env.DATA_PROVIDER);
