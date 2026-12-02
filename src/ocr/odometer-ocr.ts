import type { TextRecognitionResult } from '@react-native-ml-kit/text-recognition';

export type OdometerCandidate = {
  km: number;
  /** Texto original encontrado na foto (para o usuário conferir). */
  raw: string;
  /** Altura do texto na foto; o número do odômetro costuma ser o maior. */
  height: number;
};

/**
 * Roda o OCR (ML Kit, no próprio aparelho, sem internet) na foto e devolve os números
 * que podem ser o odômetro, do mais provável para o menos provável.
 *
 * O módulo nativo é carregado sob demanda: se o app estiver rodando sem ele
 * (ex.: Expo Go), lançamos um erro claro e a tela cai para a digitação manual.
 */
export async function readOdometerFromPhoto(
  imageUri: string,
  lastKnownKm: number | null,
): Promise<OdometerCandidate[]> {
  let result: TextRecognitionResult;
  try {
    const TextRecognition = require('@react-native-ml-kit/text-recognition').default;
    result = await TextRecognition.recognize(imageUri);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/linked|NativeModule|undefined/i.test(msg)) {
      throw new Error('OCR indisponível nesta versão do app (use um development build, não o Expo Go).');
    }
    throw e;
  }
  return rankCandidates(extractCandidates(result), lastKnownKm);
}

/** Exportada para facilitar testes sem o módulo nativo. */
export function extractCandidates(result: TextRecognitionResult): OdometerCandidate[] {
  const found = new Map<number, OdometerCandidate>();

  for (const block of result.blocks) {
    for (const line of block.lines) {
      // Junta dígitos separados por espaço/ponto de milhar ("45 321", "45.321"),
      // mas não por vírgula/ponto decimal seguido de 1 dígito (hodômetro parcial "123.4").
      const text = line.text
        .replace(/[Oo]/g, '0')
        .replace(/[Il|]/g, '1')
        .replace(/(\d)[ .](?=\d{3}\b)/g, '$1');

      const matches = text.match(/\d+(?:[.,]\d)?/g) ?? [];
      for (const m of matches) {
        if (/[.,]\d$/.test(m)) continue; // provavelmente "trip" com decimal
        if (m.length < 3 || m.length > 7) continue;
        const km = parseInt(m, 10);
        if (!Number.isFinite(km) || km <= 0) continue;
        const height = line.frame?.height ?? 0;
        const prev = found.get(km);
        if (!prev || prev.height < height) {
          found.set(km, { km, raw: line.text, height });
        }
      }
    }
  }
  return [...found.values()];
}

export function rankCandidates(
  candidates: OdometerCandidate[],
  lastKnownKm: number | null,
): OdometerCandidate[] {
  const score = (c: OdometerCandidate) => {
    let s = c.height; // texto maior = mais provável
    s += String(c.km).length * 20; // odômetro costuma ter 5-6 dígitos
    if (lastKnownKm !== null) {
      const diff = c.km - lastKnownKm;
      // Plausível: igual ou acima da última leitura e não absurdamente distante.
      if (diff >= 0 && diff < 30000) s += 1000 - diff / 30;
      else if (diff < 0) s -= 500;
    }
    return s;
  };
  return [...candidates].sort((a, b) => score(b) - score(a)).slice(0, 5);
}
