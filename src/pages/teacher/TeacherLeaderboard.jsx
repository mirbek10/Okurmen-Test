import { useEffect, useState } from "react";
import { GraduationCap } from "lucide-react";
import { axiosUser } from "@/shared/lib/api/axiosUser";
import { PageSkeleton } from "@/shared/ui/Skeleton";

const formatRating = (value) => (Number(value) || 0).toFixed(1).replace(".", ",");

export function TeacherLeaderboard() {
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    axiosUser.get("/teachers/leaderboard")
      .then((response) => { if (mounted) setTeachers(response.data?.teachers || []); })
      .catch(() => { if (mounted) setError("Не удалось загрузить рейтинг. Проверьте интернет и обновите страницу."); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  if (loading) return <PageSkeleton variant="list" label="Загружаем рейтинг преподавателей…" />;

  return <div className="rank-page">
    <section className="dashboard-heading">
      <div><h1>Рейтинг преподавателей</h1><p>Место зависит от среднего результата учеников.</p></div>
    </section>

    {error ? <p className="form-error" role="alert">{error}</p> : <section className="panel">
      <div className="panel-head"><h2>Все преподаватели</h2><span className="chip">{teachers.length}</span></div>
      {teachers.length === 0 ? <div className="empty-note"><GraduationCap size={26} /><strong>Список пока пуст</strong><span>Преподаватели появятся здесь после завершённых тестов.</span></div> : <ol className="rank-list">
        {teachers.map((teacher, index) => {
          const name = teacher.name || teacher.username || "Без имени";
          return <li className="rank-row" key={teacher._id || teacher.id}>
            <span className="rank-place" data-place={index + 1}>{index + 1}</span>
            <span className="rank-avatar" style={{ width: 42, height: 42 }}>{name.trim().slice(0, 1).toUpperCase()}</span>
            <span className="rank-copy"><strong>{name}</strong><small>Тестов: {teacher.testsCount || 0} · Учеников: {teacher.studentsCount || 0}</small></span>
            <span className="rank-score">{formatRating(teacher.rating)}%</span>
          </li>;
        })}
      </ol>}
    </section>}
  </div>;
}
