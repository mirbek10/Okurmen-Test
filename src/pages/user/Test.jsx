"use client";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  CheckCircle,
  AlertTriangle,
  Shuffle,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useSetAnswere } from "@/app/stores/user/setAnswer";
import { useTestStatus } from "@/app/stores/user/getTestStatus";
import { axiosUser } from "@/shared/lib/api/axiosUser";
import { participantConfig } from "@/shared/lib/api/participant";
import FocusGuard from "@/shared/lib/focusGuard/FocusGuard";
import Swal from "sweetalert2";
import { TestSkeleton } from "@/shared/ui/Skeleton";

const generateTestSessionId = (categoryId, studentId) => {
  const timestamp = Date.now();
  return `${categoryId}-${studentId}-${timestamp}`;
};

export const StudentTestPage = () => {
  const navigate = useNavigate();
  const params = useParams();
  const categoryId = params.id || params["*"] || "";

  const { postAnswe, forcePostAnswere } = useSetAnswere();
  const { status, testDuration, startedAt, getStatus } = useTestStatus();

  const [loading, setLoading] = useState(true);
  const [testQuestions, setTestQuestions] = useState([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [submissionError, setSubmissionError] = useState("");
  const [studentData] = useState(() => {
    try {
      const user = JSON.parse(localStorage.getItem("user") || "null");
      return user?.student || user;
    } catch {
      return null;
    }
  });
  const [testSessionId, setTestSessionId] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [totalSecondsLeft, setTotalSecondsLeft] = useState(null);
  const [testResult, setTestResult] = useState(null);
  const submissionStartedRef = useRef(false);
  const secondsPerQuestion = testDuration && testQuestions.length
    ? (testDuration * 60) / testQuestions.length
    : 60;
  const isRopTest = categoryId === "\u0420\u041e\u041f";

  const code = useMemo(() => {
    try {
      const storedCode = localStorage.getItem("code");
      return storedCode ? JSON.parse(storedCode) : null;
    } catch (e) {
      console.error("Ошибка получения кода:", e);
      return null;
    }
  }, []);

  // Вопросы выдаёт сервер: без правильных ответов и одинаковые для одной попытки.
  useEffect(() => {
    if (!categoryId) return undefined;
    const studentId = studentData?.studentId;
    if (!code || !studentId) {
      setError("Вы не подключены к тесту. Введите код ещё раз");
      setLoading(false);
      return undefined;
    }

    let active = true;
    const sessionKey = `test_session_${categoryId}`;
    let sessionId = localStorage.getItem(sessionKey);
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(sessionId) || "null");
    } catch {
      // Повреждённая запись: начнём новую попытку.
    }
    if (!sessionId || saved?.studentId !== studentId) {
      sessionId = generateTestSessionId(categoryId, studentId);
      saved = null;
      localStorage.setItem(sessionKey, sessionId);
      localStorage.setItem(sessionId, JSON.stringify({ studentId, category: categoryId, answers: {} }));
    }

    setLoading(true);
    setError(null);
    axiosUser.get(`/test/questions/${encodeURIComponent(code)}/${studentId}`, { ...participantConfig(), params: { attempt: sessionId } })
      .then(({ data }) => {
        if (!active) return;
        const ids = new Set(data.questions.map((question) => question._id));
        const savedAnswers = Object.entries(saved?.answers || {}).filter(([id]) => ids.has(id));
        setSelectedAnswers(Object.fromEntries(savedAnswers));
        setCurrentQuestionIndex(Math.min(saved?.currentIndex || 0, data.questions.length - 1));
        setTestQuestions(data.questions);
        setTestSessionId(sessionId);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || "Не удалось загрузить вопросы. Проверьте интернет");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [categoryId, code, studentData]);

  useEffect(() => {
    if (!testSessionId || !testQuestions.length) return;

    const saveProgress = () => {
      try {
        const sessionData = {
          studentId: studentData?.studentId || "guest",
          category: categoryId,
          answers: selectedAnswers,
          currentIndex: currentQuestionIndex,
          lastSaved: new Date().toISOString(),
        };
        localStorage.setItem(testSessionId, JSON.stringify(sessionData));
      } catch (err) {
        console.error("Ошибка сохранения прогресса:", err);
      }
    };

    saveProgress();
  }, [testSessionId, testQuestions, selectedAnswers, currentQuestionIndex, categoryId, studentData]);

  const submitTest = useCallback(
    async (finalAnswers, isAuto) => {
      if (isSubmitting || submissionStartedRef.current || !testQuestions.length) return;

      submissionStartedRef.current = true;
      setIsSubmitting(true);
      setSubmissionError("");

      const formattedAnswers = testQuestions.map((question) => ({
        questionId: question._id,
        answer: question.options[finalAnswers[question._id]] ?? null,
      }));

      const payload = {
        testCode: String(code || ""),
        studentId: studentData?.studentId || 0,
        studentName: studentData?.name || "Анонимный студент",
        category: categoryId,
        answers: formattedAnswers,
        totalQuestions: testQuestions.length,
        answeredQuestions: Object.keys(finalAnswers).length,
        testSessionId: testSessionId,
      };

      try {
        let savedResponse;
        if (isAuto) {
          savedResponse = await forcePostAnswere(payload);
        } else {
          savedResponse = await postAnswe(payload);
        }

        localStorage.removeItem(`test_session_${categoryId}`);
        if (testSessionId) {
          localStorage.removeItem(testSessionId);
        }

        setTestResult({
          correct: savedResponse?.result?.correctAnswers ?? 0,
          total: savedResponse?.result?.totalQuestions ?? testQuestions.length,
          name: studentData?.name || "Ученик",
        });
        localStorage.removeItem("code");
        setIsSubmitting(false);
      } catch (err) {
        console.error("Ошибка при отправке ответов:", err);
        setSubmissionError(err.message || "Ошибка при отправке результатов. Попробуйте ещё раз.");
        setIsSubmitting(false);
        submissionStartedRef.current = false;
      }
    },
    [
      testQuestions,
      code,
      studentData,
      categoryId,
      testSessionId,
      postAnswe,
      forcePostAnswere,
      isSubmitting,
    ]
  );
  const selectedAnswersRef = useRef(selectedAnswers);
  const submitTestRef = useRef(submitTest);
  selectedAnswersRef.current = selectedAnswers;
  submitTestRef.current = submitTest;

  useEffect(() => {
    if (!code || isSubmitting) return;

    getStatus(String(code));

    const intervalId = setInterval(() => {
      getStatus(String(code));
    }, 5000);

    return () => clearInterval(intervalId);
  }, [code, getStatus, isSubmitting]);

  useEffect(() => {
    if (status === "finished" && !isSubmitting && !submissionStartedRef.current) {
      console.log("Тест завершен удаленно. Авто-отправка ответов...");
      submitTest(selectedAnswers, "auto");
    }
  }, [status, selectedAnswers, submitTest, isSubmitting]);

  useEffect(() => {
    if (!isRopTest || status !== "started" || !testDuration || !testQuestions.length || testResult || isSubmitting) return undefined;
    const totalSeconds = Math.max(1, Math.round(testDuration * 60));
    setSecondsLeft(Math.max(1, Math.ceil(totalSeconds / testQuestions.length)));
    const timer = setInterval(() => {
      setSecondsLeft((seconds) => {
        if (seconds > 1) return seconds - 1;
        clearInterval(timer);
        if (currentQuestionIndex < testQuestions.length - 1) {
          setCurrentQuestionIndex((index) => index + 1);
          window.scrollTo({ top: 0, behavior: "smooth" });
        } else {
          submitTestRef.current(selectedAnswersRef.current, "auto");
        }
        return 0;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isRopTest, status, testDuration, currentQuestionIndex, testQuestions.length, testResult, isSubmitting]);

  useEffect(() => {
    if (!isRopTest || status !== "started" || !testDuration || !startedAt || testResult || isSubmitting) return undefined;
    const endAt = startedAt + testDuration * 60 * 1000;
    const updateRemaining = () => {
      const remaining = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setTotalSecondsLeft(remaining);
      if (remaining === 0) submitTestRef.current(selectedAnswersRef.current, "auto");
    };
    updateRemaining();
    const timer = setInterval(updateRemaining, 1000);
    return () => clearInterval(timer);
  }, [isRopTest, status, testDuration, startedAt, testResult, isSubmitting]);

  const handleAnswerChange = (questionId, optionIndex) => {
    setSelectedAnswers(prev => {
      const updated = { ...prev };
      updated[questionId] = optionIndex;
      return updated;
    });
  };

  const handleNext = () => {
    if (isRopTest) return;
    if (currentQuestionIndex < testQuestions.length - 1) {
      setCurrentQuestionIndex(prev => prev + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrev = () => {
    if (isRopTest) return;
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(prev => prev - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const goToQuestion = (index) => {
    if (isRopTest) return;
    setCurrentQuestionIndex(index);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleManualSubmit = async () => {
    const answeredCount = Object.keys(selectedAnswers).length;
    const totalCount = testQuestions.length;

    let message = "Вы уверены, что хотите завершить тест?";
    if (answeredCount < totalCount) {
      message = `Вы ответили на ${answeredCount} из ${totalCount} вопросов. Всё равно завершить?`;
    }

    const result = await Swal.fire({
      title: "Завершить тест?",
      text: message,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Да, завершить",
      cancelButtonText: "Отмена",
      reverseButtons: true,
    });

    if (result.isConfirmed) {
      submitTest(selectedAnswers);
    }
  };

  const progressPercentage = testQuestions.length
    ? ((currentQuestionIndex + 1) / testQuestions.length) * 100
    : 0;

  const currentQuestion = testQuestions[currentQuestionIndex];
  const questionId = currentQuestion ? (currentQuestion._id || currentQuestion.id || `q_${currentQuestionIndex}`) : null;
  const currentAnswer = questionId ? selectedAnswers[questionId] : undefined;
  const isLastQuestion = currentQuestionIndex === testQuestions.length - 1;

  const handleRopContinue = () => {
    if (!isRopTest || currentAnswer === undefined) return;
    if (isLastQuestion) {
      submitTest(selectedAnswers);
      return;
    }
    setCurrentQuestionIndex((index) => index + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const getCategoryName = () => {
    if (!categoryId) return "Тест";
    if (categoryId === "mixed") return "Смешанный тест";
    return categoryId;
  };

  const categoryDisplayName = getCategoryName();

  const handleResetTest = useCallback(() => {
    localStorage.removeItem(`test_session_${categoryId}`);
    if (testSessionId) {
      localStorage.removeItem(testSessionId);
    }
  }, [categoryId, testSessionId]);

  if (loading)
    return <TestSkeleton />;

  if (testResult) {
    const percent = testResult.total ? Math.round((testResult.correct / testResult.total) * 100) : 0;
    return <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl shadow-lg p-8 max-w-lg w-full text-center"><CheckCircle className="mx-auto text-green-500 mb-4" size={56} /><p className="text-gray-500 mb-2">Тест завершён</p><h1 className="text-3xl font-bold text-gray-900 mb-6">Результат: {testResult.name}</h1><div className="rounded-xl bg-blue-50 p-6"><p className="text-5xl font-bold text-blue-700">{testResult.correct} / {testResult.total}</p><p className="mt-2 text-gray-600">правильных ответов · {percent}%</p></div><p className="mt-6 text-gray-500">Ответы сохранены. Можно закрыть эту страницу.</p></div></div>;
  }

  if (error)
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-lg shadow-lg p-8 max-w-md w-full text-center">
          <AlertTriangle className="mx-auto text-red-500 mb-4" size={48} />
          <div className="text-gray-800 font-semibold mb-2">{error}</div>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => window.location.reload()}
              className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700"
            >
              Попробовать снова
            </button>
            <button
              onClick={() => navigate("/")}
              className="border border-slate-300 px-6 py-2 rounded-lg text-slate-700 hover:bg-slate-50"
            >
              На главную
            </button>
          </div>
        </div>
      </div>
    );

  if (isSubmitting)
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-lg shadow-lg p-8 max-w-md w-full text-center">
          <div className="text-gray-600 mb-4">Сохранение результатов...</div>
        </div>
      </div>
    );

  if (!testQuestions.length || !currentQuestion)
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-lg shadow-lg p-8 max-w-md w-full text-center">
          <div className="text-gray-600 mb-4">Тест не загружен</div>
          <p className="text-sm text-gray-500 mb-6">
            Попробуйте обновить страницу
          </p>
          <button
            onClick={() => window.location.reload()}
            className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700"
          >
            Обновить
          </button>
        </div>
      </div>
    );

  return (
    <>
      <FocusGuard reload={() => handleResetTest()} isTestActive={!isSubmitting && testQuestions.length > 0} />
      <div className="min-h-screen bg-gray-50 py-8 px-4">
        <div className="max-w-4xl mx-auto">
          <div className="mb-6">
            {submissionError && (
              <div role="alert" className="mb-4 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between">
                <span>{submissionError}. Ваши ответы сохранены на этом устройстве, попробуйте отправить ещё раз.</span>
                <button
                  type="button"
                  onClick={() => submitTest(selectedAnswersRef.current, false)}
                  disabled={isSubmitting}
                  className="shrink-0 rounded-lg bg-red-700 px-4 py-2 font-bold text-white transition hover:bg-red-800 disabled:opacity-50"
                >
                  Повторить отправку
                </button>
              </div>
            )}
            <div className="flex items-center justify-between mb-2">
              <h1 className="text-2xl font-bold text-gray-800">
                {categoryDisplayName} | {testQuestions.length}{" "}
                вопросов
              </h1>
              <span
                className={`text-sm font-medium ${status === "started" ? "text-green-600" : "text-red-600"
                  }`}
              >
                {status === "started" ? "● АКТИВЕН" : "● ЗАВЕРШЕНИЕ..."}
              </span>
            </div>

            <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
              <div
                className="bg-blue-600 h-full transition-all duration-300"
                style={{ width: `${progressPercentage}%` }}
              />
            </div>
            <div className="flex items-center justify-between mt-2">
              <span className="text-sm text-gray-600">
                Вопрос {currentQuestionIndex + 1} из {testQuestions.length}
              </span>
              <span className="text-sm text-gray-600">
                Отвечено: {Object.keys(selectedAnswers).length} из{" "}
                {testQuestions.length}
              </span>
            </div>
            {isRopTest && status === "started" && <div className="mt-3 flex flex-wrap gap-3 text-sm font-semibold"><span className={`rounded-lg px-3 py-2 font-mono ${totalSecondsLeft !== null && totalSecondsLeft <= 60 ? "bg-red-100 text-red-700" : "bg-blue-50 text-blue-800"}`} aria-live="polite">Общее время: {totalSecondsLeft === null ? "--:--" : `${String(Math.floor(totalSecondsLeft / 60)).padStart(2, "0")}:${String(totalSecondsLeft % 60).padStart(2, "0")}`}</span><span className={`rounded-lg px-3 py-2 font-mono ${secondsLeft <= 10 ? "bg-red-100 text-red-700" : "bg-amber-50 text-amber-800"}`}>На вопрос: {String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:{String(secondsLeft % 60).padStart(2, "0")} ({Math.floor(secondsPerQuestion / 60)} мин {Math.round(secondsPerQuestion % 60)} сек)</span></div>}
          </div>

          <div className="bg-white rounded-lg shadow-md p-6 border-2 border-gray-200 mb-6">
            <div className="flex items-start justify-between mb-4">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <span className="bg-blue-100 text-blue-800 text-xs font-semibold px-2.5 py-0.5 rounded">
                    Вопрос {currentQuestionIndex + 1}
                  </span>
                  <span className="bg-gray-100 text-gray-700 text-xs px-2 py-0.5 rounded">
                    {currentQuestion.difficulty || "средний"}
                  </span>
                </div>
                <h3 className="text-lg font-semibold text-gray-800">
                  {currentQuestion.question}
                </h3>
              </div>
              {currentAnswer !== undefined && (
                <CheckCircle
                  className="text-green-500 flex-shrink-0 ml-2"
                  size={24}
                />
              )}
            </div>

            <div className="space-y-3">
              {currentQuestion.options.map((option, optionIndex) => {
                const isSelected = currentAnswer === optionIndex;

                return (
                  <div
                    key={`${questionId}-option-${optionIndex}`}
                    className={`relative rounded-lg border-2 p-4 cursor-pointer transition-all ${isSelected
                      ? "border-blue-500 bg-blue-50"
                      : "border-gray-200 hover:border-blue-300 hover:bg-gray-50"
                      }`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleAnswerChange(questionId, optionIndex);
                    }}
                  >
                    <div className="flex items-center">
                      <div
                        className={`w-5 h-5 rounded-full border-2 mr-3 flex items-center justify-center ${isSelected
                          ? "border-blue-600 bg-blue-600"
                          : "border-gray-400"
                          }`}
                      >
                        {isSelected && (
                          <div className="w-2 h-2 bg-white rounded-full"></div>
                        )}
                      </div>
                      <span
                        className={`flex-1 ${isSelected
                          ? "font-medium text-blue-900"
                          : "text-gray-700"
                          }`}
                      >
                        {option}
                      </span>
                      {isSelected && (
                        <CheckCircle className="text-blue-600 ml-2" size={20} />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {isRopTest ? (
            <div className="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4 text-center text-sm font-medium text-blue-800">
              {currentAnswer === undefined
                ? "Сосредоточьтесь на этом вопросе. После ответа можно перейти дальше; если время закончится, вопрос сменится автоматически."
                : "Ответ сохранён. Можно перейти к следующему вопросу."}
              {currentAnswer !== undefined && <button type="button" onClick={handleRopContinue} disabled={isSubmitting} className="mx-auto mt-3 flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{isLastQuestion ? "Завершить тест" : "Следующий вопрос"}<ChevronRight size={18} /></button>}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-4 mb-6">
                <button
                  onClick={handlePrev}
                  disabled={currentQuestionIndex === 0}
                  className="flex items-center gap-2 px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
                >
                  <ChevronLeft size={20} />
                  Назад
                </button>

                {!isLastQuestion ? (
                  <button
                    onClick={handleNext}
                    className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
                  >
                    Следующий
                    <ChevronRight size={20} />
                  </button>
                ) : (
                  <button
                    onClick={handleManualSubmit}
                    disabled={isSubmitting}
                    className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors font-medium"
                  >
                    Завершить тест
                    <CheckCircle size={20} />
                  </button>
                )}
              </div>

              <div className="bg-white rounded-lg shadow-md p-6 border border-gray-200">
            <h3 className="font-semibold text-gray-800 mb-4">
              Навигация по вопросам:
            </h3>
            <div className="grid grid-cols-10 gap-2">
              {testQuestions.map((question, index) => {
                const qId = question._id || question.id || `q_${index}`;
                const isAnswered = selectedAnswers[qId] !== undefined;
                const isCurrent = index === currentQuestionIndex;

                return (
                  <button
                    key={qId}
                    onClick={() => goToQuestion(index)}
                    className={`h-10 rounded-lg flex items-center justify-center text-sm font-medium transition-all ${isCurrent
                      ? "bg-blue-600 text-white ring-2 ring-blue-300"
                      : isAnswered
                        ? "bg-green-100 text-green-700 border border-green-300 hover:bg-green-200"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                      }`}
                  >
                    {index + 1}
                  </button>
                );
              })}
            </div>
              </div>
            </>
          )}

          <div className="mt-6 bg-blue-50 rounded-lg p-4 border border-blue-200">
            <h3 className="font-semibold text-gray-800 mb-2">
              📝 Информация о тесте:
            </h3>
            <ul className="text-sm text-gray-600 space-y-1">
              <li>
                • Категория:{" "}
                <span className="font-medium">{categoryDisplayName}</span>
              </li>
              <li>
                • Всего вопросов:{" "}
                <span className="font-medium">{testQuestions.length}</span>
              </li>
              <li>
                • Ответов сохранено:{" "}
                <span className="font-medium">
                  {Object.keys(selectedAnswers).length}
                </span>
              </li>
              <li>• Прогресс автоматически сохраняется</li>
            </ul>
          </div>
        </div>
      </div>
    </>
  );
};

