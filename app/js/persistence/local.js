import { validate } from '../domain/model.js';

export const key = 'meu-orcamento-v1';
export function parseBackup(text) {
  return validate(JSON.parse(text.replace(/^\uFEFF/, '')));
}
export const exportBackup = (data) => JSON.stringify(data, null, 2);

export function localRepository(getStorage = () => window.localStorage) {
  let protectedData = false;
  return {
    read() {
      try {
        const saved = getStorage().getItem(key);
        return saved === null ? validate({ version: 1, entries: [], periods: {} }) : parseBackup(saved);
      } catch {
        protectedData = true;
        throw Error(
          'Não foi possível ler seus dados. Os originais estão protegidos. As mudanças nesta sessão ficarão só na memória.',
        );
      }
    },
    write(data) {
      if (protectedData)
        throw Error(
          'Os dados originais estão protegidos. Exporte as mudanças desta sessão antes de sair.',
        );
      try {
        getStorage().setItem(key, JSON.stringify(data));
      } catch {
        throw Error('Não foi possível salvar neste dispositivo. Exporte um backup antes de sair.');
      }
    },
  };
}
