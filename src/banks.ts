import rawBank from "../data/gaafa.json";
import type { Bank, Choice, OptionId, Question, Store } from "./types";
import { LETTERS } from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOptionId(value: unknown): value is OptionId {
  return typeof value === "string" && LETTERS.includes(value as OptionId);
}

export function parseBank(value: unknown): Bank {
  if (!isRecord(value)) {
    throw new Error("El archivo no es un objeto JSON.");
  }
  if (typeof value.id !== "string" || !value.id.trim()) {
    throw new Error("Falta el id del banco.");
  }
  if (typeof value.title !== "string" || !value.title.trim()) {
    throw new Error("Falta el título del banco.");
  }
  if (!Array.isArray(value.questions) || value.questions.length === 0) {
    throw new Error("El banco no tiene preguntas.");
  }

  const seen = new Set<string>();
  const questions = value.questions.map((item, index): Question => {
    const label = `La pregunta ${index + 1}`;
    if (!isRecord(item)) {
      throw new Error(`${label} no es válida.`);
    }
    if (typeof item.id !== "string" || !item.id.trim()) {
      throw new Error(`${label} no tiene id.`);
    }
    if (typeof item.text !== "string" || !item.text.trim()) {
      throw new Error(`${label} no tiene enunciado.`);
    }
    const id = item.id.trim();
    if (seen.has(id)) {
      throw new Error(`Hay dos preguntas con el id ${id}.`);
    }
    seen.add(id);
    if (!Array.isArray(item.options)) {
      throw new Error(`${label} no tiene opciones.`);
    }

    const options = new Map<OptionId, string>();
    for (const option of item.options) {
      if (!isRecord(option) || !isOptionId(option.id) || typeof option.text !== "string" || !option.text.trim()) {
        throw new Error(`${label} tiene una opción incompleta.`);
      }
      if (options.has(option.id)) {
        throw new Error(`${label} repite la opción ${option.id}.`);
      }
      options.set(option.id, option.text.trim());
    }
    if (options.size !== LETTERS.length) {
      throw new Error(`${label} tiene que incluir las opciones A, B, C y D.`);
    }
    if (!isOptionId(item.correct)) {
      throw new Error(`${label} no indica una respuesta correcta A–D.`);
    }

    const choices: Choice[] = LETTERS.map((letter) => ({ id: letter, text: options.get(letter)! }));
    return { id, text: item.text.trim(), options: choices, correct: item.correct };
  });

  return {
    id: value.id.trim(),
    title: value.title.trim(),
    source: typeof value.source === "string" && value.source.trim() ? value.source.trim() : undefined,
    questions,
  };
}

export const builtinBank = parseBank(rawBank);

export function banksIn(store: Store): Bank[] {
  return [builtinBank, ...store.importedBanks];
}

export function findBank(store: Store, id: string): Bank | null {
  return banksIn(store).find((bank) => bank.id === id) ?? null;
}
