import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ClipboardList, Trophy, Users } from "lucide-react";
import { axiosUser } from "@/shared/lib/api/axiosUser";
import { useAuthStore } from "@/app/stores/auth/authStore";
import { PageSkeleton } from "@/shared/ui/Skeleton";

const finishedFormat = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

// Уровень результата: цвет задаётся в App.css через data-score.
const scoreLevel = (score) => (score >= 80 ? "high" : score >= 50 ? "mid" : "low");

const getStudentScore = (student) => {
  const answers = Array.isArray(student?.answers) ? student.answers : [];
  const total = answers.length;
  const correct = answers.filter((item) => Boolean(item?.isCorrect)).length;
  return total > 0 ? Math.round((correct / total) * 100) : 0;
};

const getResultSummary = (result) => {
  const students = Array.isArray(result?.students) ? result.students : [];
  const studentsCount = students.length;
  const totalScore = students.reduce((acc, student) => acc + getStudentScore(student), 0);
  const avgScore = studentsCount > 0 ? Math.round(totalScore / studentsCount) : 0;
  return { studentsCount, avgScore };
};

const formatRating = (value) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "0,0";
  return numeric.toFixed(1).replace(".", ",");
};

const getStudentKey = (student) => {
  const email = String(student?.email || "").trim().toLowerCase();
  if (email) return `email:${email}`;
  const name = String(student?.name || "").trim().toLowerCase();
  return name ? `name:${name}` : `id:${student?.id || "unknown"}`;
};

const buildStudentsSummary = (results) => {
  const summaryMap = new Map();
  results.forEach((result) => {
    const students = Array.isArray(result?.students) ? result.students : [];
    students.forEach((student) => {
      const key = getStudentKey(student);
      const score = getStudentScore(student);
      const existing = summaryMap.get(key) || {
        key,
        name: student?.name || "Без имени",
        email: student?.email || "",
        testsCount: 0,
        totalScore: 0
      };
      existing.testsCount += 1;
      existing.totalScore += score;
      summaryMap.set(key, existing);
    });
  });

  return Array.from(summaryMap.values())
    .map((item) => ({ 
      ...item, 
      avgScore: item.testsCount > 0 ? Math.trunc((item.totalScore / item.testsCount) * 10) / 10 : 0 
    }))
    .sort((a, b) => b.avgScore - a.avgScore);
};

export function TeacherDashboard() {
  const { user } = useAuthStore();
  const [tests, setTests] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedResultId, setExpandedResultId] = useState(null);

  useEffect(() => {
    let mounted = true;
    const loadData = async () => {
      try {
        const [testsResp, resultsResp] = await Promise.all([
          axiosUser.get("/teacher/tests"),
          axiosUser.get("/teacher/results"),
        ]);
        if (!mounted) return;
        setTests(testsResp.data?.tests || []);
        setResults(resultsResp.data?.results || []);
      } catch {
        if (mounted) setError("Не удалось загрузить данные. Проверьте интернет и обновите страницу.");
      } finally {
        if (mounted) setLoading(false);
      }
    };
    loadData();
    return () => { mounted = false; };
  }, []);

  const stats = useMemo(() => {
    const studentsTotal = results.reduce((acc, r) => acc + getResultSummary(r).studentsCount, 0);
    const scoreSum = results.reduce((acc, r) => acc + (getResultSummary(r).avgScore * getResultSummary(r).studentsCount), 0);
    const rating = studentsTotal > 0 ? Math.trunc((scoreSum / studentsTotal) * 10) / 10 : 0;
    return {
      testsCount: user?.testsCount || tests.length,
      studentsCount: user?.studentsCount || studentsTotal,
      rating: user?.rating ?? rating,
    };
  }, [results, tests, user]);

  const studentsSummary = useMemo(() => buildStudentsSummary(results), [results]);

  if (loading) return <PageSkeleton variant="list" label="Загружаем панель преподавателя…" />;

  return <div className="rank-page">
    <section className="dashboard-heading">
      <div><h1>Здравствуйте, {user?.name || user?.username || "преподаватель"}</h1><p>Ваши тесты и результаты учеников.</p></div>
    </section>

    {error && <p className="form-error" role="alert">{error}</p>}

    <section className="dashboard-overview" aria-label="Краткая статистика">
      <div className="overview-item"><span><ClipboardList size={18} /> Создано тестов</span><strong>{stats.testsCount}</strong></div>
      <div className="overview-item"><span><Users size={18} /> Учеников</span><strong>{stats.studentsCount}</strong></div>
      <div className="overview-item"><span><Trophy size={18} /> Средний результат</span><strong>{formatRating(stats.rating)}%</strong></div>
    </section>

    <div className="panel-grid">
      <section className="panel">
        <div className="panel-head"><h2>Текущие тесты</h2><span className="chip">{tests.length}</span></div>
        {tests.length === 0 ? <EmptyState title="Текущих тестов нет" text="Здесь появится тест, который администратор создаст для вашей группы." /> : <ul className="rank-list">
          {tests.map((test) => <li className="rank-row" key={test.id}>
            <span className="rank-copy"><strong>{test.category}</strong><small>Группа {test.group || "не указана"} · код {test.code}</small></span>
            <span className={`chip ${test.started ? "chip-success" : ""}`}>{test.started ? "Идёт" : "Ожидает запуска"}</span>
          </li>)}
        </ul>}
      </section>

      <section className="panel">
        <div className="panel-head"><h2>Лучшие ученики</h2></div>
        {studentsSummary.length === 0 ? <EmptyState title="Результатов пока нет" text="Список появится после первого завершённого теста." /> : <ol className="rank-list">
          {studentsSummary.slice(0, 5).map((student, index) => <li className="rank-row" key={student.key}>
            <span className="rank-place" data-place={index + 1}>{index + 1}</span>
            <span className="rank-copy"><strong>{student.name}</strong><small>{student.email}</small></span>
            <span className="rank-score" data-score={scoreLevel(student.avgScore)}>{formatRating(student.avgScore)}%</span>
          </li>)}
        </ol>}
      </section>
    </div>

    <section className="panel">
      <div className="panel-head"><h2>История тестов</h2><span className="chip">{results.length}</span></div>
      {results.length === 0 ? <EmptyState title="Завершённых тестов нет" text="После завершения теста здесь будут результаты каждого ученика." /> : <ul className="rank-list">
        {results.map((result) => {
          const { studentsCount, avgScore } = getResultSummary(result);
          const id = result._id || result.id || `${result.category}-${result.finishedAt}`;
          const isOpen = expandedResultId === id;
          return <li className="result-item" key={id}>
            <button type="button" className="rank-row result-toggle" aria-expanded={isOpen} onClick={() => setExpandedResultId(isOpen ? null : id)}>
              <span className="rank-copy"><strong>{result.category || "Общий тест"}</strong><small>{result.finishedAt ? finishedFormat.format(new Date(result.finishedAt)) : "Дата не указана"} · Учеников: {studentsCount}</small></span>
              <span className="rank-score" data-score={scoreLevel(avgScore)}>{formatRating(avgScore)}%</span>
              <ChevronDown size={19} className={`result-chevron ${isOpen ? "is-open" : ""}`} />
            </button>
            {isOpen && <ul className="result-students">
              {(result.students || []).map((student, index) => {
                const score = getStudentScore(student);
                return <li key={student.id || index}>
                  <span>{student.name || "Без имени"}</span>
                  <small>{student.answers?.filter((answer) => answer.isCorrect).length || 0} из {student.answers?.length || 0}</small>
                  <b data-score={scoreLevel(score)}>{score}%</b>
                </li>;
              })}
            </ul>}
          </li>;
        })}
      </ul>}
    </section>
  </div>;
}

function EmptyState({ title, text }) {
  return <div className="empty-note"><ClipboardList size={26} /><strong>{title}</strong><span>{text}</span></div>;
}
