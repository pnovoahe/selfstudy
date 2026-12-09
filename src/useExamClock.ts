import { useCallback, useEffect, useRef } from "react";
import { useApp } from "./context";
import { commitExamTime, mapExam } from "./storage";
import { addElapsed } from "./timing";

export function useExamClock(examId: string, questionId: string, running: boolean): () => void {
  const { update } = useApp();
  const updateRef = useRef(update);
  updateRef.current = update;
  const questionRef = useRef(questionId);
  const committedRef = useRef(Date.now());

  const flush = useCallback(() => {
    const now = Date.now();
    const delta = now - committedRef.current;
    if (delta < 40) return;
    committedRef.current = now;
    const currentQuestion = questionRef.current;
    commitExamTime(examId, currentQuestion, delta);
    updateRef.current((store) => mapExam(store, examId, (exam) => addElapsed(exam, currentQuestion, delta)));
  }, [examId]);

  useEffect(() => {
    if (questionRef.current === questionId) return;
    flush();
    questionRef.current = questionId;
  }, [questionId, flush]);

  useEffect(() => {
    if (!running) return;
    committedRef.current = Date.now();
    const interval = window.setInterval(flush, 1000);
    window.addEventListener("pagehide", flush);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [running, flush]);

  return flush;
}
