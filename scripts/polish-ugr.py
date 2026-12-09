#!/usr/bin/env python3
"""Pule la redacción de data/ugr-*.json. No abre data/gaafa.json.

Mantiene la letra correcta, las cifras, los plazos, las siglas y los niveles
(A2, C1). Si una corrección no se puede comprobar, se deja la pregunta original.
Reanuda desde data/.ugr-progress/polish.jsonl.

  scripts/.venv/bin/python scripts/polish-ugr.py --check
  scripts/.venv/bin/python scripts/polish-ugr.py --dry-run --limit 6
  scripts/.venv/bin/python scripts/polish-ugr.py
"""

from __future__ import annotations

import argparse
import difflib
import importlib.util
import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
PROGRESS = DATA / ".ugr-progress" / "polish.jsonl"

STEM_RATIO = 0.70
OPTION_RATIO = 0.58

NUMBER_WORDS = (
    "dieciseis|diecisiete|dieciocho|diecinueve|"
    "veintiuno|veintiuna|veintidos|veintitres|veinticuatro|veinticinco|veintiseis|veintisiete|veintiocho|veintinueve|"
    "doscientos|trescientos|cuatrocientos|quinientos|seiscientos|setecientos|ochocientos|novecientos|"
    "treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|ciento|cien|mil|"
    "primero|primera|primer|segundo|segunda|tercero|tercera|tercer|"
    "cuarto|cuarta|quinto|quinta|sexto|sexta|septimo|septima|octavo|octava|noveno|novena|decimo|decima|"
    "once|doce|trece|catorce|quince|veinte|diez|nueve|ocho|siete|seis|cinco|cuatro|tres|dos|uno|unico"
)
TOKEN_RE = re.compile(rf"\b[abc][12]\b|\b(?:{NUMBER_WORDS})\b|\d+(?:[.,]\d+)?%?", re.IGNORECASE)
ACRONYM_RE = re.compile(r"\b[A-ZÁÉÍÓÚÑ]{2,}\b")


def load_generator():
    path = Path(__file__).resolve().parent / "generate-ugr.py"
    spec = importlib.util.spec_from_file_location("generate_ugr", path)
    if spec is None or spec.loader is None:
        raise RuntimeError("No se pudo cargar generate-ugr.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def strip_accents(text: str) -> str:
    normalized = unicodedata.normalize("NFD", text)
    return "".join(character for character in normalized if unicodedata.category(character) != "Mn")


def squash(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def comparable(text: str) -> str:
    return strip_accents(squash(text)).lower()


def locks(text: str) -> tuple[tuple[str, ...], tuple[str, ...]]:
    folded = comparable(text)
    numbers = tuple(token.lower() for token in TOKEN_RE.findall(folded))
    acronyms = tuple(ACRONYM_RE.findall(text))
    return numbers, acronyms


def ratio(before: str, after: str) -> float:
    return difflib.SequenceMatcher(None, comparable(before), comparable(after)).ratio()


def tidy_stem(text: str) -> str:
    stem = squash(text)
    stem = stem.replace("¿¿", "¿")
    if stem.endswith("??"):
        stem = stem[:-1]
    if not stem.startswith("¿") and "?" in stem:
        stem = "¿" + stem
    if stem.startswith("¿") and len(stem) > 1 and stem[1].islower():
        stem = "¿" + stem[1].upper() + stem[2:]
    if stem.startswith("¿") and not stem.endswith("?"):
        stem = stem.rstrip(" .") + "?"
    return stem


def tidy_option(text: str) -> str:
    return squash(text)


def question_view(question: dict) -> dict[str, str]:
    options = {option["id"]: option["text"] for option in question["options"]}
    return {"text": question["text"], **options}


def accept(original: dict, revised: dict[str, str]) -> str | None:
    stem = tidy_stem(revised["text"])
    options = {letter: tidy_option(revised[letter]) for letter in ("A", "B", "C", "D")}
    if stem.count("¿") != 1 or stem.count("?") != 1 or not stem.startswith("¿") or not stem.endswith("?"):
        return "signos"
    if not 25 <= len(stem) <= 500:
        return "longitud"
    if len(set(options.values())) < 4 or any(len(text) < 2 or len(text) > 400 for text in options.values()):
        return "opciones"
    fields = {"text": (original["text"], stem), **{letter: (original[letter], options[letter]) for letter in "ABCD"}}
    for before, after in fields.values():
        if locks(before) != locks(after):
            return "datos"
    if ratio(original["text"], stem) < STEM_RATIO:
        return "enunciado"
    for letter in "ABCD":
        if ratio(original[letter], options[letter]) < OPTION_RATIO:
            return f"opcion {letter}"
    revised["text"] = stem
    for letter in "ABCD":
        revised[letter] = options[letter]
    return None


def prompt_for(question: dict) -> tuple[str, str]:
    system = (
        "Eres corrector de oposiciones en español de España. "
        "Corriges una pregunta tipo test ya escrita. Cambias solo la redacción: "
        "el enunciado empieza por ¿ y termina en ?, la concordancia, los artículos y el orden de la frase. "
        "Puedes quitar la muletilla «Según el texto» si no aporta. "
        "No cambies cifras, porcentajes, plazos, niveles como A2 o C1, siglas, nombres de órganos ni el sentido de ninguna opción. "
        "No añadas datos. Si la frase ya está bien, déjala casi igual. "
        "Responde solo con un objeto JSON, sin markdown."
    )
    shown = "\n".join(
        [f"1. {question['text']}"] + [f"   {letter}: {question[letter]}" for letter in "ABCD"]
    )
    user = f"""Ejemplo de formato, no lo copies:
1. Según el texto, qué órgano aprueba la norma?
   A: El Consejo de Gobierno
   B: El Claustro
   C: El Rector
   D: El Consejo Social
{{"preguntas":[{{"n":1,"enunciado":"¿Qué órgano aprueba la norma?","opciones":{{"A":"El Consejo de Gobierno","B":"El Claustro","C":"El Rector","D":"El Consejo Social"}}}}]}}

Pregunta:
{shown}

Devuelve solo:
{{"preguntas":[{{"n":1,"enunciado":"...","opciones":{{"A":"...","B":"...","C":"...","D":"..."}}}}]}}"""
    return system, user


def revised_from(payload: dict, generator) -> dict[str, str] | None:
    raw_items = payload.get("preguntas") or payload.get("questions")
    if not isinstance(raw_items, list) or len(raw_items) != 1 or not isinstance(raw_items[0], dict):
        return None
    item = raw_items[0]
    stem = str(item.get("enunciado") or item.get("text") or "").strip()
    parsed = generator.parse_options(item.get("opciones") or item.get("options"))
    if parsed is None or not stem:
        return None
    return {"text": stem, **parsed}


def complete(model, tokenizer, system: str, user: str) -> str:
    from mlx_lm import generate

    messages = [{"role": "system", "content": system}, {"role": "user", "content": user}]
    prompt = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
    kwargs = {"max_tokens": 500, "verbose": False}
    try:
        from mlx_lm.sample_utils import make_sampler

        kwargs["sampler"] = make_sampler(temp=0.1)
    except Exception:
        kwargs["temp"] = 0.1
    return generate(model, tokenizer, prompt=prompt, **kwargs)


def polish_question(model, tokenizer, generator, question: dict) -> tuple[dict[str, str] | None, str]:
    original = question_view(question)
    system, user = prompt_for(original)
    reason = "json"
    for _attempt in range(2):
        payload = generator.extract_json(complete(model, tokenizer, system, user))
        if payload is None:
            reason = "json"
            continue
        revised = revised_from(payload, generator)
        if revised is None:
            reason = "json"
            continue
        reason = accept(original, revised)
        if reason is None:
            return revised, "ok"
    return None, reason or "rechazada"


def read_progress(path: Path) -> dict[str, dict]:
    done: dict[str, dict] = {}
    if not path.exists():
        return done
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        record = json.loads(line)
        done[record["id"]] = record
    return done


def bank_files(only: set[str]) -> list[Path]:
    paths = []
    for path in sorted(DATA.glob("ugr-*.json")):
        if path.name == "gaafa.json" or "gaafa" in path.name:
            continue
        bank = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(bank, dict) or "gaafa" in str(bank.get("id", "")):
            raise SystemExit(f"Rehusando {path.name}: no es un banco UGR.")
        if only and bank.get("id") not in only:
            continue
        paths.append(path)
    return paths


def apply_record(question: dict, record: dict) -> None:
    question["text"] = record["text"]
    by_letter = {option["id"]: option["text"] for option in record["options"]}
    for option in question["options"]:
        option["text"] = by_letter[option["id"]]


def write_bank(path: Path, expected_ids: list[str], done: dict[str, dict]) -> None:
    if path.name == "gaafa.json" or not path.name.startswith("ugr-"):
        raise SystemExit(f"No se escribe {path.name}.")
    current = json.loads(path.read_text(encoding="utf-8"))
    ids = [question["id"] for question in current["questions"]]
    if ids != expected_ids:
        raise SystemExit(f"{path.name} cambió en disco; no lo sobrescribo.")
    for question in current["questions"]:
        record = done.get(question["id"])
        if record is None:
            continue
        before = question["correct"]
        apply_record(question, record)
        if question["correct"] != before:
            raise SystemExit(f"La letra correcta de {question['id']} iba a cambiar.")
    temporary = path.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(current, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(path)


def show_diff(question_id: str, original: dict[str, str], revised: dict[str, str] | None, reason: str) -> None:
    print(f"\n{question_id}  {reason}", flush=True)
    if revised is None:
        return
    pairs = [("enunciado", "text"), *[(letter, letter) for letter in "ABCD"]]
    for label, key in pairs:
        if comparable(original[key]) == comparable(revised[key]):
            continue
        print(f"  - {label}: {original[key]}", flush=True)
        print(f"  + {label}: {revised[key]}", flush=True)


def run_check() -> None:
    original = {
        "text": "Según el texto, cuál es el principio que garantiza la igualdad en la comunidad universitaria andaluza?",
        "A": "La autonomía universitaria",
        "B": "La igualdad de trato",
        "C": "La libertad de cátedra",
        "D": "El mérito y la capacidad",
    }
    revised = {
        "text": "¿Cuál es el principio que garantiza la igualdad en la comunidad universitaria andaluza?",
        "A": "La autonomía universitaria",
        "B": "La igualdad de trato",
        "C": "La libertad de cátedra",
        "D": "El mérito y la capacidad",
    }
    if accept(dict(original), dict(revised)) is not None:
        raise SystemExit(f"La corrección de signos debía aceptarse ({accept(dict(original), dict(revised))}, ratio {ratio(original['text'], revised['text']):.2f}).")
    changed_year = dict(revised)
    changed_year["A"] = "16 de diciembre de 2023"
    dated = dict(original)
    dated["A"] = "16 de diciembre de 2024"
    if accept(dated, changed_year) != "datos":
        raise SystemExit("Un cambio de año tenía que rechazarse.")
    unrelated = dict(revised)
    unrelated["text"] = "¿Qué órgano aprueba el presupuesto de la universidad?"
    if accept(dict(original), unrelated) is None:
        raise SystemExit("Un enunciado distinto tenía que rechazarse.")
    if locks("una comunidad de dos cursos, nivel A2 y 33%")[0] != ("dos", "a2", "33%"):
        raise SystemExit(f"Los datos fijados no cuadran: {locks('una comunidad de dos cursos, nivel A2 y 33%')}")
    if locks("ECTS y UGR")[1] != ("ECTS", "UGR"):
        raise SystemExit("Las siglas no se fijaron.")
    print("comprobaciones de la corrección: bien", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", action="append", default=[], help="Id de banco, repetible.")
    parser.add_argument("--limit", type=int, default=0, help="Cuántas preguntas pendientes corregir. 0 es todas.")
    parser.add_argument("--dry-run", action="store_true", help="Muestra los cambios y no escribe los bancos.")
    parser.add_argument("--check", action="store_true", help="Comprueba las reglas sin cargar el modelo.")
    args = parser.parse_args()
    if args.check:
        run_check()
        return

    generator = load_generator()
    selected = set(args.only)
    paths = bank_files(selected)
    if not paths:
        sys.exit("No hay bancos UGR que corregir.")
    done = {} if args.dry_run else read_progress(PROGRESS)
    pending: list[tuple[Path, list[str], dict]] = []
    for path in paths:
        bank = json.loads(path.read_text(encoding="utf-8"))
        ids = [question["id"] for question in bank["questions"]]
        waiting = [question for question in bank["questions"] if question["id"] not in done]
        pending.append((path, ids, waiting))
    total = sum(len(waiting) for _path, _ids, waiting in pending)
    cap = args.limit if args.limit > 0 else total
    print(f"{total} preguntas pendientes; se corrigen {min(cap, total)}.", flush=True)
    if cap == 0:
        return

    (model, tokenizer), model_name = generator.load_model()
    print(f"Modelo en uso: {model_name}", flush=True)
    if not args.dry_run:
        PROGRESS.parent.mkdir(parents=True, exist_ok=True)
    handle = None if args.dry_run else PROGRESS.open("a", encoding="utf-8")
    seen = 0
    changed = 0
    try:
        for path, ids, waiting in pending:
            for question in waiting:
                if seen >= cap:
                    return
                seen += 1
                original = question_view(question)
                revised, reason = polish_question(model, tokenizer, generator, question)
                kept = revised if revised is not None else original
                if revised is not None and comparable(original["text"]) == comparable(revised["text"]) and all(
                    comparable(original[letter]) == comparable(revised[letter]) for letter in "ABCD"
                ):
                    reason = "igual"
                else:
                    changed += int(revised is not None)
                show_diff(question["id"], original, revised, reason if revised is not None else f"rechazada: {reason}")
                if handle is None:
                    continue
                record = {
                    "id": question["id"],
                    "text": kept["text"] if revised is None else revised["text"],
                    "options": [
                        {"id": letter, "text": (kept if revised is None else revised)[letter]} for letter in "ABCD"
                    ],
                }
                handle.write(json.dumps({"id": question["id"], **record}, ensure_ascii=False) + "\n")
                handle.flush()
                done[question["id"]] = record
                write_bank(path, ids, done)
                print(f"  [{seen}/{min(cap, total)}] {path.name}", flush=True)
    finally:
        if handle is not None:
            handle.close()
        print(f"Corregidas con cambio: {changed}. Revisadas: {seen}.", flush=True)


if __name__ == "__main__":
    main()
