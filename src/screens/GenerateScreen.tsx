import { useMemo, useState } from "react";
import { findBank } from "../banks";
import { bankAcronym, nextCodes } from "../codes";
import { ScreenTitle } from "../icons";
import { useApp } from "../context";
import { mistakeIds, planTanda, shuffle, tandaWarning } from "../exam";
import { formatScore } from "../format";
import { activeProfile } from "../storage";
import type { Exam, ExamMode, OptionId } from "../types";
import { LETTERS } from "../types";

function parseCount(value: string, label: string, max: number): number | string {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    return `${label} tiene que ser un entero entre 1 y ${max}.`;
  }
  return parsed;
}

function parsePoints(value: string, label: string): number | string {
  const parsed = Number(value.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
    return `${label} tiene que ser un número entre 0 y 100.`;
  }
  return parsed;
}

export function GenerateScreen() {
  const { store, update, go, setNotice } = useApp();
  const profile = activeProfile(store);
  const bank = profile ? findBank(store, profile.activeBankId) : null;
  const setup = store.lastSetup;
  const [questionsText, setQuestionsText] = useState(String(setup.questionsPerExam));
  const [examsText, setExamsText] = useState(String(setup.examCount));
  const [correctText, setCorrectText] = useState(String(setup.scoring.correct));
  const [wrongText, setWrongText] = useState(String(setup.scoring.wrong));
  const [shuffleOptions, setShuffleOptions] = useState(setup.shuffle);
  const [includeFailures, setIncludeFailures] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const failed = useMemo(() => (profile && bank ? mistakeIds(profile, bank) : []), [profile, bank]);
  const bankIds = useMemo(() => bank?.questions.map((question) => question.id) ?? [], [bank]);
  const perExam = Number(questionsText);
  const examCount = Number(examsText);
  const countsReady = Number.isInteger(perExam) && perExam >= 1 && Number.isInteger(examCount) && examCount >= 1;
  const warning = countsReady ? tandaWarning(bankIds.length, failed.length, perExam, examCount, includeFailures) : null;
  const points = Number(correctText.replace(",", "."));
  const penalty = Number(wrongText.replace(",", "."));
  const previewReady = Number.isFinite(points) && Number.isFinite(penalty) && Number.isInteger(perExam) && perExam >= 1;
  const exclusive = includeFailures && failed.length >= Math.min(perExam, bankIds.length) && failed.length > 0;
  const sized = previewReady ? Math.min(perExam, exclusive ? failed.length : bankIds.length) : 0;

  if (!profile || !bank) {
    return (
      <section className="card stack">
        <p>Entra con tu nombre para crear una tanda.</p>
        <button type="button" onClick={() => go({ name: "home" })}>
          Volver
        </button>
      </section>
    );
  }

  const person = profile;
  const activeBank = bank;

  function create() {
    const questionsPerExam = parseCount(questionsText, "Las preguntas por examen", 500);
    const count = parseCount(examsText, "El número de exámenes", 20);
    const correct = parsePoints(correctText, "Los puntos por acierto");
    const wrong = parsePoints(wrongText, "La penalización");
    const problem = [questionsPerExam, count, correct, wrong].find((item) => typeof item === "string");
    if (typeof problem === "string" || typeof questionsPerExam !== "number" || typeof count !== "number") {
      setError(typeof problem === "string" ? problem : "Revisa los números.");
      return;
    }
    if (typeof correct !== "number" || typeof wrong !== "number") return;
    if (bankIds.length === 0) {
      setError("Este banco no tiene preguntas.");
      return;
    }
    const useFailures = includeFailures && failed.length > 0;
    const questionSets = planTanda(bankIds, failed, questionsPerExam, count, useFailures);
    const mode: ExamMode = useFailures ? "mistakes" : "random";
    const createdAt = new Date().toISOString();
    const codes = nextCodes(person.exams, bankAcronym(activeBank.title), questionSets.length);
    const exams: Exam[] = questionSets.map((questionIds, index) => {
      const optionOrder: Record<string, OptionId[]> = {};
      for (const questionId of questionIds) {
        const question = bank!.questions.find((item) => item.id === questionId);
        const letters = question ? question.options.map((option) => option.id) : [...LETTERS];
        optionOrder[questionId] = shuffleOptions ? shuffle(letters) : letters;
      }
      return {
        id: crypto.randomUUID(),
        code: codes[index]!,
        bankId: bank!.id,
        createdAt,
        questionIds,
        optionOrder,
        scoring: { correct, wrong },
        mode,
        status: "pending",
        answers: {},
      };
    });
    update((current) => ({
      ...current,
      lastSetup: { questionsPerExam, examCount: count, scoring: { correct, wrong }, shuffle: shuffleOptions },
      profiles: current.profiles.map((item) =>
        item.id === profile!.id ? { ...item, exams: [...item.exams, ...exams] } : item,
      ),
    }));
    setNotice(null);
    go({ name: "exam", examId: exams[0].id });
  }

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        create();
      }}
    >
      <ScreenTitle icon="list">Nueva tanda</ScreenTitle>
      <p className="muted">
        {bank.questions.length === 1 ? "1 pregunta" : `${bank.questions.length} preguntas`} en {bank.title}.
        {failed.length > 0
          ? ` ${failed.length === 1 ? "Hay 1 pregunta fallada." : `Hay ${failed.length} preguntas falladas.`}`
          : ""}
      </p>
      <label>
        Preguntas por examen
        <input inputMode="numeric" value={questionsText} onChange={(event) => setQuestionsText(event.target.value)} />
      </label>
      <label>
        Exámenes en la tanda
        <input inputMode="numeric" value={examsText} onChange={(event) => setExamsText(event.target.value)} />
      </label>
      <label>
        Puntos por acierto
        <input inputMode="decimal" value={correctText} onChange={(event) => setCorrectText(event.target.value)} />
      </label>
      <label>
        Puntos que resta un fallo
        <input inputMode="decimal" value={wrongText} onChange={(event) => setWrongText(event.target.value)} />
      </label>
      <p className="muted">Las preguntas sin responder valen 0.</p>
      <div className="row">
        <button
          type="button"
          onClick={() => {
            setCorrectText("1");
            setWrongText("0.33");
          }}
        >
          Como oposición (+1 / −0,33)
        </button>
        <button type="button" onClick={() => setWrongText("0")}>
          Sin penalización
        </button>
      </div>
      <label className="check">
        <input type="checkbox" checked={shuffleOptions} onChange={(event) => setShuffleOptions(event.target.checked)} />
        Barajar el orden de las respuestas
      </label>
      {failed.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={includeFailures} onChange={(event) => setIncludeFailures(event.target.checked)} />
          Incluir preguntas falladas
        </label>
      )}
      {previewReady && sized > 0 && (
        <p className="muted">
          Cada examen puede ir de {formatScore(-sized * (Number.isFinite(penalty) ? penalty : 0))} a {formatScore(sized * points)}.
        </p>
      )}
      {warning && <p className="notice">{warning}</p>}
      {error && <p className="notice">{error}</p>}
      <button className="primary" type="submit" disabled={bankIds.length === 0}>
        Generar
      </button>
    </form>
  );
}
