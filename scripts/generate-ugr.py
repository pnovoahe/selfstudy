#!/usr/bin/env python3
"""Genera los bancos data/ugr-*.json a partir de los PDF de ugr/.

Usa un modelo local (mlx-lm). No forma parte de la web.
Reanuda desde data/.ugr-progress/<banco>.jsonl.

  scripts/.venv/bin/python scripts/generate-ugr.py --list
  scripts/.venv/bin/python scripts/generate-ugr.py --only ugr-rd99
  scripts/.venv/bin/python scripts/generate-ugr.py
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UGR = ROOT / "ugr"
DATA = ROOT / "data"
PROGRESS = DATA / ".ugr-progress"
CACHE = Path(__file__).resolve().parent / ".cache"
OCR_SRC = Path(__file__).resolve().parent / "ocr_pdf.swift"
OCR_BIN = CACHE / "ocr_pdf"

PRIMARY_MODEL = "mlx-community/Qwen2.5-14B-Instruct-4bit"
FALLBACK_MODEL = "mlx-community/Qwen2.5-7B-Instruct-4bit"

SOURCES = [
    {"id": "ugr-lua", "match": "TEMA 3", "title": "Ley 1/2026, Universitaria para Andalucía"},
    {"id": "ugr-rd822", "match": "TEMA 4", "title": "Real Decreto 822/2021, de organización de las enseñanzas universitarias"},
    {"id": "ugr-rd99", "match": "TEMA 5", "title": "Real Decreto 99/2011, de enseñanzas oficiales de doctorado"},
    {"id": "ugr-rd1002", "match": "TEMA 6", "title": "Real Decreto 1002/2010, de expedición de títulos universitarios oficiales"},
    {"id": "ugr-rd534", "match": "TEMA 7", "title": "Real Decreto 534/2024, de acceso a las enseñanzas de Grado"},
    {"id": "ugr-mperm", "match": "TEMA 8 Modific", "title": "Modificación del Reglamento de permanencia de la UGR"},
    {"id": "ugr-perm", "match": "TEMA 8.pdf", "title": "Reglamento de permanencia de la UGR"},
    {"id": "ugr-rga", "match": "TEMA 9", "title": "Reglamento de gestión académica de la Universidad de Granada"},
    {"id": "ugr-nevc", "match": "TEMA 10", "title": "Normativa de evaluación y de calificación de los estudiantes de la UGR"},
    {"id": "ugr-rref", "match": "TEMA 11", "title": "Reglamento de régimen económico-financiero de la Universidad de Granada"},
    {"id": "ugr-ppto", "match": "TEMA 12", "title": "Presupuesto de la Universidad de Granada 2026"},
    {"id": "ugr-lfpa", "match": "TEMA 19", "title": "Ley 5/2023, de la Función Pública de Andalucía"},
]

ARTICLE_RE = re.compile(r"^Artículo\s+(\d+(?:\s+bis)?|único)\.?\s*(.*)$")
DISP_RE = re.compile(
    r"^Disposición\s+(adicional|transitoria|derogatoria|final)\s+"
    r"(primera|segunda|tercera|cuarta|quinta|sexta|séptima|septima|octava|novena|décima|decima|única|unica|\d+)\.?\s*(.*)$"
)
SECTION_RE = re.compile(r"^(\d+\.\d+)\.?\s+([A-ZÁÉÍÓÚÑ].{8,})$")
HEADER_RE = re.compile(
    r"^(BOLETÍN OFICIAL DEL ESTADO|LEGISLACIÓN CONSOLIDADA|"
    r"Boletín Oficial de la Universidad de Granada.*|"
    r"Presupuesto Universidad de Granada.*|PRESUPUESTO EJERCICIO.*|"
    r"Texto consolidado.*|Página\s+\d+.*|-\s*\d+\s*-|\d+)$",
    re.IGNORECASE,
)
APARTADO_RE = re.compile(r"(?m)^(?:[1-9]|1\d)\.\s+\S")
LETTERS = ("A", "B", "C", "D")

STYLE_FALLBACK = (
    "Según el artículo citado, señala la respuesta correcta. "
    "Las opciones incorrectas cambian un solo dato: un plazo, un órgano o una palabra. "
    "A veces la opción «Todas son correctas» solo vale si el texto acumula varios mandatos compatibles."
)


def nfc(value: str) -> str:
    return unicodedata.normalize("NFC", value)


def fold(value: str) -> str:
    text = nfc(value).lower()
    text = text.replace("«", '"').replace("»", '"').replace("“", '"').replace("”", '"')
    text = text.replace("’", "'")
    return re.sub(r"\s+", " ", text).strip()


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def study_pdfs() -> list[Path]:
    chosen: dict[str, Path] = {}
    for path in sorted(UGR.glob("*.pdf")):
        if nfc(path.name).lower().startswith("ejemplo"):
            continue
        chosen.setdefault(sha256(path), path)
    return list(chosen.values())


def source_for(path: Path) -> dict | None:
    name = nfc(path.name)
    if "TEMA 8" in name and "Modific" in name:
        return next(item for item in SOURCES if item["id"] == "ugr-mperm")
    for item in SOURCES:
        if item["id"] == "ugr-mperm":
            continue
        if item["match"] in name:
            return item
    return None


def pdftotext(path: Path) -> list[str]:
    raw = subprocess.check_output(["pdftotext", "-layout", str(path), "-"], text=True, errors="replace")
    return raw.split("\f")


def clean_lines(page: str) -> list[str]:
    lines = []
    for raw in page.splitlines():
        line = raw.strip()
        if not line or HEADER_RE.match(line):
            continue
        if re.search(r"(?:\.\s*){8,}", line):
            continue
        lines.append(line)
    return lines


def heading_of(line: str) -> tuple[str, float, str] | None:
    article = ARTICLE_RE.match(line)
    if article:
        token = re.sub(r"\s+", "", article.group(1).lower())
        number = 0.0 if token == "único" else float(re.match(r"\d+", token).group(0))
        if "bis" in token:
            number += 0.5
        title = article.group(2).strip(" .")
        label = f"Artículo {article.group(1)}" + (f". {title}" if title else "")
        return token, number, label.rstrip(".")
    disposition = DISP_RE.match(line)
    if disposition:
        kind, ordinal, title = disposition.group(1), disposition.group(2), disposition.group(3).strip(" .")
        label = f"Disposición {kind} {ordinal}" + (f". {title}" if title else "")
        return f"d-{kind}-{ordinal}".lower(), 1000.0, label.rstrip(".")
    return None


def unwrap(lines: list[str]) -> str:
    paragraphs: list[str] = []
    buffer = ""
    for line in lines:
        if line == "":
            if buffer:
                paragraphs.append(buffer)
                buffer = ""
            continue
        if buffer.endswith("-") and line[:1].islower():
            buffer = buffer[:-1] + line
        elif buffer:
            buffer = f"{buffer} {line}"
        else:
            buffer = line
    if buffer:
        paragraphs.append(buffer)
    return "\n".join(paragraphs).strip()


def digit_ratio(text: str) -> float:
    if not text:
        return 0.0
    return sum(character.isdigit() for character in text) / len(text)


def list_heavy(text: str) -> bool:
    rows = [row.strip() for row in text.splitlines() if row.strip()]
    if len(rows) < 8:
        return False
    short = sum(1 for row in rows if len(row) < 70)
    return short / len(rows) > 0.65


def question_count(unit: Unit) -> int:
    text = unit.text()
    if list_heavy(text) or len(text) < 900:
        return 1
    apartados = sum(1 for line in unit.lines if APARTADO_RE.match(line.strip()))
    return 2 if apartados >= 2 else 1


class Unit:
    def __init__(self, key: str, label: str, page: int, number: float) -> None:
        self.key = key
        self.label = label
        self.page = page
        self.number = number
        self.lines: list[str] = []

    def text(self) -> str:
        return unwrap(self.lines)

    def body_length(self) -> int:
        return len(self.text())


def extract_units(path: Path, bank_id: str) -> list[Unit]:
    pages = pdftotext(path)
    units: list[Unit] = []
    current: Unit | None = None
    part = 1

    def close() -> None:
        nonlocal current
        if current is None:
            return
        units.append(current)
        current = None

    for page_number, page in enumerate(pages, start=1):
        index_page = sum(1 for line in page.splitlines() if re.search(r"(?:\.\s*){8,}", line)) >= 3
        for line in clean_lines(page):
            if re.match(r"^ANEXO\b", line):
                close()
                continue
            found = heading_of(line) if not index_page else None
            if found is None:
                if current is not None and not index_page:
                    current.lines.append(line)
                continue
            token, number, label = found
            if current is not None and current.body_length() > 250 and current.number >= 5 and number <= 1:
                part += 1
            close()
            current = Unit(f"p{part}-{token}", label, page_number, number)

    close()
    best: dict[str, Unit] = {}
    for unit in units:
        text = unit.text()
        if len(text) < 80:
            continue
        if bank_id == "ugr-ppto" and digit_ratio(text) > 0.22:
            continue
        previous = best.get(unit.key)
        if previous is None or (unit.page, len(text)) > (previous.page, previous.body_length()):
            best[unit.key] = unit

    if bank_id == "ugr-ppto":
        memory = memory_units(pages)
        ordered = memory + [best[key] for key in best]
    else:
        ordered = list(best.values())

    ordered.sort(key=lambda unit: (unit.page, unit.number, unit.key))
    return ordered


def memory_units(pages: list[str]) -> list[Unit]:
    """Apartados en prosa del marco del presupuesto, antes de las bases."""
    chunks: list[Unit] = []
    current: Unit | None = None
    started_rules = False
    for page_number, page in enumerate(pages, start=1):
        if started_rules:
            break
        for line in clean_lines(page):
            if line.startswith("Artículo 1."):
                started_rules = True
                break
            section = SECTION_RE.match(line)
            if section:
                if current is not None:
                    chunks.append(current)
                current = Unit(f"m-{section.group(1)}", f"Apartado {section.group(1)}. {section.group(2).strip(' .')}", page_number, 0)
                continue
            if current is not None:
                current.lines.append(line)
    if current is not None:
        chunks.append(current)
    kept = []
    for unit in chunks:
        text = unit.text()
        if 350 <= len(text) <= 7000 and digit_ratio(text) < 0.15:
            kept.append(unit)
    return kept


def compile_ocr() -> Path:
    CACHE.mkdir(parents=True, exist_ok=True)
    if OCR_BIN.exists() and OCR_BIN.stat().st_mtime >= OCR_SRC.stat().st_mtime:
        return OCR_BIN
    subprocess.check_call(
        ["swiftc", "-O", "-framework", "Vision", "-framework", "PDFKit", "-framework", "AppKit", "-o", str(OCR_BIN), str(OCR_SRC)],
    )
    return OCR_BIN


def example_style() -> str:
    cached = CACHE / "ejemplo-style.txt"
    if cached.exists() and cached.stat().st_size > 200:
        return cached.read_text(encoding="utf-8")
    example = next(UGR.glob("ejemplo*.pdf"), None)
    text = ""
    if example is not None:
        try:
            binary = compile_ocr()
            text = subprocess.check_output([str(binary), str(example), "6"], text=True, errors="replace")
        except (OSError, subprocess.CalledProcessError) as error:
            print(f"OCR del ejemplo no disponible ({error}). Se usa el estilo de reserva.", file=sys.stderr)
    excerpt = style_excerpt(text) if text.strip() else STYLE_FALLBACK
    CACHE.mkdir(parents=True, exist_ok=True)
    cached.write_text(excerpt, encoding="utf-8")
    return excerpt


def style_excerpt(text: str) -> str:
    blocks = [block.strip() for block in text.split("---PAGE---") if block.strip()]
    useful = []
    for block in blocks:
        if "?" in block or re.search(r"(?m)^[ABCD][\)\.]", block):
            useful.append(block)
    chosen = "\n\n".join(useful[:2]) if useful else text
    chosen = re.sub(r"\n{3,}", "\n\n", chosen).strip()
    if len(chosen) < 80:
        return STYLE_FALLBACK
    return chosen[:1600]


def prompt_for(unit: Unit, norm: str, style: str, count: int) -> tuple[str, str]:
    excerpt = unit.text()
    if len(excerpt) > 9000:
        excerpt = excerpt[:9000]
    system = (
        "Eres un tribunal de oposición de la Universidad de Granada. "
        "Redactas preguntas tipo test en español, con cuatro opciones y una sola correcta, "
        "usando exclusivamente el texto que se te da. No inventes plazos, órganos, cifras ni excepciones. "
        "Cada distractor cambia un dato real del texto y queda falso. "
        "Reparte la letra correcta: no uses siempre la D. "
        "Responde solo con un objeto JSON, sin markdown."
    )
    user = f"""Norma: {norm}
Unidad: {unit.label}
Página de inicio: {unit.page}

Texto:
{excerpt}

Estilo de referencia, sin copiarlo. Esas muestras no marcan la respuesta:
{style}

Escribe {count} pregunta{"s" if count > 1 else ""}. {"Cada una debe preguntar una regla distinta." if count > 1 else ""}
La cita es un fragmento copiado tal cual del texto, de 12 a 30 palabras.
Formato:
{{"preguntas":[{{"enunciado":"...","opciones":{{"A":"...","B":"...","C":"...","D":"..."}},"correcta":"A","cita":"..."}}]}}"""
    return system, user


def extract_json(raw: str) -> dict | None:
    start = raw.find("{")
    if start < 0:
        return None
    depth = 0
    for index, character in enumerate(raw[start:], start):
        if character == "{":
            depth += 1
        elif character == "}":
            depth -= 1
            if depth == 0:
                try:
                    value = json.loads(raw[start : index + 1])
                except json.JSONDecodeError:
                    return None
                return value if isinstance(value, dict) else None
    return None


def citation_ok(article: str, quote: str) -> bool:
    folded = fold(quote)
    words = folded.split()
    if len(words) < 8:
        return False
    return folded in fold(article)


def as_questions(payload: dict, unit: Unit, article: str) -> list[dict] | None:
    raw_items = payload.get("preguntas") or payload.get("questions")
    if raw_items is None and "enunciado" in payload:
        raw_items = [payload]
    if not isinstance(raw_items, list) or not raw_items:
        return None
    accepted = []
    for item in raw_items:
        if not isinstance(item, dict):
            return None
        stem = str(item.get("enunciado") or item.get("text") or "").strip()
        options = item.get("opciones") or item.get("options")
        correct = str(item.get("correcta") or item.get("correct") or "").strip().upper()[:1]
        quote = str(item.get("cita") or item.get("quote") or "").strip()
        parsed = parse_options(options)
        if parsed is None or correct not in LETTERS:
            return None
        if len(stem) < 40 or len(stem) > 500:
            return None
        if len(set(parsed.values())) < 4:
            return None
        if any(len(text) < 2 for text in parsed.values()):
            return None
        if not citation_ok(article[:9000], quote):
            return None
        own_article = re.match(r"Artículo\s+(\d+(?:\s+bis)?|único)", unit.label)
        if own_article:
            expected = re.sub(r"\s+", "", own_article.group(1).lower())
            cited = re.findall(r"art[ií]culo\s+(\d+(?:\s+bis)?)", stem, flags=re.IGNORECASE)
            if any(re.sub(r"\s+", "", cite.lower()) != expected for cite in cited):
                return None
        accepted.append(
            {
                "text": stem,
                "options": [{"id": letter, "text": parsed[letter]} for letter in LETTERS],
                "correct": correct,
                "feedback": f"{unit.label}, página {unit.page}",
            }
        )
    return accepted or None


def parse_options(options: object) -> dict[str, str] | None:
    found: dict[str, str] = {}
    if isinstance(options, dict):
        for key, value in options.items():
            letter = str(key).strip().upper()[:1]
            if letter in LETTERS and isinstance(value, str) and value.strip():
                found[letter] = value.strip()
    elif isinstance(options, list):
        for option in options:
            if not isinstance(option, dict):
                continue
            letter = str(option.get("id") or "").strip().upper()[:1]
            text = option.get("text") or option.get("texto")
            if letter in LETTERS and isinstance(text, str) and text.strip():
                found[letter] = text.strip()
    if set(found) != set(LETTERS):
        return None
    return found


def load_model():
    from mlx_lm import load

    try:
        print(f"Cargando {PRIMARY_MODEL}…", flush=True)
        return load(PRIMARY_MODEL), PRIMARY_MODEL
    except Exception as error:
        print(f"No se ha podido cargar el modelo de 14B ({error}). Se usa el de 7B.", flush=True)
        return load(FALLBACK_MODEL), FALLBACK_MODEL


def complete(model, tokenizer, system: str, user: str) -> str:
    from mlx_lm import generate

    messages = [{"role": "system", "content": system}, {"role": "user", "content": user}]
    prompt = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
    kwargs = {"max_tokens": 700, "verbose": False}
    try:
        from mlx_lm.sample_utils import make_sampler

        kwargs["sampler"] = make_sampler(temp=0.2)
    except Exception:
        kwargs["temp"] = 0.2
    return generate(model, tokenizer, prompt=prompt, **kwargs)


def generate_unit(model, tokenizer, unit: Unit, norm: str, style: str) -> list[dict]:
    article = unit.text()
    count = question_count(unit)
    system, user = prompt_for(unit, norm, style, count)
    for _attempt in range(2):
        raw = complete(model, tokenizer, system, user)
        payload = extract_json(raw)
        if payload is None:
            continue
        questions = as_questions(payload, unit, article)
        if questions:
            return questions[:count]
    return []


def read_progress(path: Path) -> dict[str, dict]:
    done: dict[str, dict] = {}
    if not path.exists():
        return done
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        record = json.loads(line)
        done[record["key"]] = record
    return done


def write_bank(source: dict, pdf_name: str, records: list[dict]) -> Path:
    questions = []
    for record in records:
        for question in record.get("questions") or []:
            questions.append(question)
    for index, question in enumerate(questions, start=1):
        question["id"] = f"{source['id']}-{index:03d}"
    bank = {
        "id": source["id"],
        "title": source["title"],
        "source": pdf_name,
        "questions": questions,
    }
    destination = DATA / f"{source['id']}.json"
    destination.write_text(json.dumps(bank, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return destination


def ordered_records(units: list[Unit], done: dict[str, dict]) -> list[dict]:
    return [done[unit.key] for unit in units if unit.key in done]


def run_source(source: dict, path: Path, model, tokenizer, style: str) -> None:
    units = extract_units(path, source["id"])
    print(f"\n{source['id']}: {len(units)} unidades en {path.name}", flush=True)
    PROGRESS.mkdir(parents=True, exist_ok=True)
    progress_path = PROGRESS / f"{source['id']}.jsonl"
    done = read_progress(progress_path)
    with progress_path.open("a", encoding="utf-8") as handle:
        for index, unit in enumerate(units, start=1):
            if unit.key in done:
                continue
            print(f"  [{index}/{len(units)}] {unit.label[:80]}", flush=True)
            questions = []
            if model is not None:
                questions = generate_unit(model, tokenizer, unit, source["title"], style)
            record = {"key": unit.key, "page": unit.page, "label": unit.label, "questions": questions}
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")
            handle.flush()
            done[unit.key] = record
            if any(item.get("questions") for item in done.values()):
                write_bank(source, path.name, ordered_records(units, done))
            state = f"{len(questions)} pregunta" + ("s" if len(questions) != 1 else "")
            if not questions:
                state = "sin pregunta válida"
            print(f"    {state}", flush=True)
    records = ordered_records(units, done)
    kept = sum(len(record.get("questions") or []) for record in records)
    if kept == 0:
        print(f"  {source['id']} no tiene preguntas todavía.", flush=True)
        return
    destination = write_bank(source, path.name, records)
    print(f"  {kept} preguntas en {destination.relative_to(ROOT)}", flush=True)


def list_sources() -> None:
    paths = study_pdfs()
    matched = []
    for path in paths:
        source = source_for(path)
        if source is None:
            print(f"sin ficha: {path.name}")
            continue
        matched.append((source, path))
    order = {item["id"]: index for index, item in enumerate(SOURCES)}
    for source, path in sorted(matched, key=lambda item: order[item[0]["id"]]):
        units = extract_units(path, source["id"])
        doubles = sum(1 for unit in units if question_count(unit) == 2)
        print(f"{source['id']:12} {len(units):3d} unidades, {doubles:3d} con dos reglas posibles  {path.name}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", action="append", default=[], help="Id de banco, repetible. Por defecto, todos.")
    parser.add_argument("--list", action="store_true", help="Solo cuenta artículos, sin modelo.")
    args = parser.parse_args()
    if args.list:
        list_sources()
        return
    selected = set(args.only)
    jobs = []
    for path in study_pdfs():
        source = source_for(path)
        if source is None:
            continue
        if selected and source["id"] not in selected:
            continue
        jobs.append((source, path))
    if not jobs:
        sys.exit("No hay PDF que coincidan con la selección.")
    order = {item["id"]: index for index, item in enumerate(SOURCES)}
    jobs.sort(key=lambda item: order[item[0]["id"]])
    style = example_style()
    (model, tokenizer), model_name = load_model()
    print(f"Modelo en uso: {model_name}", flush=True)
    for source, path in jobs:
        run_source(source, path, model, tokenizer, style)


if __name__ == "__main__":
    main()
