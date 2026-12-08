#!/usr/bin/env python3
"""Extrae el repertorio GAAFA del PDF oficial a data/gaafa.json.

Necesita pdftotext (poppler). Falla si no salen 300 preguntas completas.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
QUESTION_RE = re.compile(r"^\s*(\d+)\.\s+(.*)$")
OPTION_RE = re.compile(r"^\s*([ABCD])\)\s*(.*)$")
ANSWER_RE = re.compile(r"^\s*Respuesta Correcta:\s*([ABCD])\s*$")
FOOTER_RE = re.compile(r"^\s*Página\s+(\d+)\s+de\s+\d+\s*$")
PAGE_MARK = re.compile(r"^\x00PAGE (\d+)$")
LETTERS = ("A", "B", "C", "D")

# Respuestas leídas del PDF para comprobar que el corte de página no desalinea.
KNOWN = {
    1: "C",
    2: "D",
    4: "A",
    10: "A",
    275: "C",
    299: "C",
    300: "D",
}
KNOWN_PAGES = {1: 1, 300: 85}


def find_pdf() -> Path:
    pdfs = sorted(ROOT.glob("*.pdf"))
    named = [path for path in pdfs if "GAAFA" in path.name.upper()]
    chosen = named[0] if named else (pdfs[0] if pdfs else None)
    if chosen is None:
        sys.exit("No hay ningún PDF en la raíz del proyecto.")
    return chosen


def clean_page(page: str) -> str:
    lines = page.splitlines()
    start = 0
    found_header = False
    for index, line in enumerate(lines):
        if "preguntas de reserva" in line:
            start = index + 1
            found_header = True
            break
    if not found_header:
        return ""
    end = len(lines)
    for index, line in enumerate(lines):
        if FOOTER_RE.match(line):
            end = index
            break
    return "\n".join(lines[start:end])


def collapse(parts: list[str]) -> str:
    return re.sub(r"\s+", " ", " ".join(part.strip() for part in parts if part.strip())).strip()


def parse_questions(cleaned: str) -> list[dict]:
    blocks: list[tuple[str, int, list[str]]] = []
    current_number: str | None = None
    current_page = 0
    question_page = 0
    current_lines: list[str] = []

    for line in cleaned.splitlines():
        page_mark = PAGE_MARK.match(line)
        if page_mark:
            current_page = int(page_mark.group(1))
            continue
        match = QUESTION_RE.match(line)
        if match:
            if current_number is not None:
                blocks.append((current_number, question_page, current_lines))
            current_number = match.group(1)
            question_page = current_page
            current_lines = [match.group(2)]
        elif current_number is not None:
            current_lines.append(line)
    if current_number is not None:
        blocks.append((current_number, question_page, current_lines))

    questions = []
    for number_text, page, lines in blocks:
        number = int(number_text)
        stem: list[str] = []
        options: dict[str, list[str]] = {}
        current_option: str | None = None
        answer: str | None = None
        for line in lines:
            if not line.strip():
                continue
            answer_match = ANSWER_RE.match(line)
            if answer_match:
                answer = answer_match.group(1)
                current_option = None
                continue
            option_match = OPTION_RE.match(line)
            if option_match:
                current_option = option_match.group(1)
                options[current_option] = [option_match.group(2)]
                continue
            if current_option is None:
                stem.append(line)
            else:
                options[current_option].append(line)

        text = collapse(stem)
        rendered = {letter: collapse(options.get(letter, [])) for letter in LETTERS}
        questions.append(
            {
                "number": number,
                "page": page,
                "text": text,
                "options": rendered,
                "correct": answer,
            }
        )
    return questions


def validate(questions: list[dict]) -> None:
    if len(questions) != 300:
        sys.exit(f"Se esperaban 300 preguntas y hay {len(questions)}.")
    numbers = [question["number"] for question in questions]
    if numbers != list(range(1, 301)):
        sys.exit(f"La numeración no es 1..300: {numbers[:10]}…")
    forbidden = ("Listado de preguntas", "verifica_doc", "Página ", "Respuesta Correcta")
    for question in questions:
        number = question["number"]
        if not question["text"]:
            sys.exit(f"La pregunta {number} no tiene enunciado.")
        if question["correct"] not in LETTERS:
            sys.exit(f"La pregunta {number} no tiene respuesta A–D.")
        for letter in LETTERS:
            option = question["options"][letter]
            if len(option) < 2:
                sys.exit(f"La pregunta {number} tiene la opción {letter} vacía.")
            for token in forbidden:
                if token in option or token in question["text"]:
                    sys.exit(f"La pregunta {number} conserva texto de cabecera o pie ({token}).")
        if question["page"] < 1:
            sys.exit(f"La pregunta {number} no tiene página del PDF.")
        expected_page = KNOWN_PAGES.get(number)
        if expected_page and question["page"] != expected_page:
            sys.exit(f"La pregunta {number} quedó en la página {question['page']}, se esperaba {expected_page}.")
        expected = KNOWN.get(number)
        if expected and question["correct"] != expected:
            sys.exit(
                f"La pregunta {number} quedó con respuesta {question['correct']}, se esperaba {expected}."
            )


def to_bank(questions: list[dict]) -> dict:
    return {
        "id": "gaafa-2022",
        "title": "Grupo Auxiliar Administrativo de la Función Administrativa (estatutario)",
        "source": "Repertorio definitivo. Procesos selectivos de estabilización 2022. Servicio Canario de la Salud.",
        "questions": [
            {
                "id": f"gaafa-{question['number']:03d}",
                "text": question["text"],
                "options": [
                    {"id": letter, "text": question["options"][letter]} for letter in LETTERS
                ],
                "correct": question["correct"],
                "feedback": f"Pregunta {question['number']}, página {question['page']} del repertorio",
            }
            for question in questions
        ],
    }


def main() -> None:
    pdf = find_pdf()
    extracted = subprocess.check_output(["pdftotext", "-layout", str(pdf), "-"], text=True)
    parts: list[str] = []
    for page in extracted.split("\f"):
        footer = next((FOOTER_RE.match(line) for line in page.splitlines() if FOOTER_RE.match(line)), None)
        cleaned = clean_page(page)
        if not cleaned.strip() or footer is None:
            continue
        parts.append(f"\x00PAGE {footer.group(1)}\n{cleaned}")
    cleaned = "\n".join(parts)
    questions = parse_questions(cleaned)
    validate(questions)
    bank = to_bank(questions)
    destination = ROOT / "data" / "gaafa.json"
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(bank, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(bank['questions'])} preguntas en {destination}")


if __name__ == "__main__":
    main()
