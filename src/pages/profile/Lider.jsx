import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, Trophy } from "lucide-react";
import { useLeaderboardStore } from "@/app/stores/admin/leaderboardStore";
import { useAuthStore } from "@/app/stores/auth/authStore";
import { axiosUser } from "@/shared/lib/api/axiosUser";
import { ListSkeleton } from "@/shared/ui/Skeleton";

function Avatar({ src, username, size }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const initial = String(username || "").trim().slice(0, 1).toUpperCase() || "?";
  return <span className="rank-avatar" style={{ width: size, height: size }}>
    {src && failedSrc !== src
      ? <img src={src} alt="" width={size} height={size} loading="lazy" onError={() => setFailedSrc(src)} />
      : initial}
  </span>;
}

const getLeaderboardWsUrl = () => {
  try {
    const apiUrl = new URL(axiosUser.defaults.baseURL);
    return `${apiUrl.protocol === "https:" ? "wss:" : "ws:"}//${apiUrl.host}/ws`;
  } catch {
    return null;
  }
};

export function Lider() {
  const { topUsers, users, loading, topLoading, error, pagination, fetchTopUsers, fetchUsers, setPage, refreshData } = useLeaderboardStore();
  const myId = useAuthStore((state) => state.user?._id);

  useEffect(() => {
    fetchTopUsers(10);
    fetchUsers();
  }, [fetchTopUsers, fetchUsers]);

  useEffect(() => {
    const wsUrl = getLeaderboardWsUrl();
    if (!wsUrl) return undefined;

    const socket = new WebSocket(wsUrl);
    socket.onmessage = (event) => {
      try {
        if (JSON.parse(event.data)?.type === "leaderboard:updated") refreshData();
      } catch {
        // Не JSON — сообщение не для нас.
      }
    };
    return () => {
      if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.close();
    };
  }, [refreshData]);

  const firstLoad = (loading || topLoading) && users.length === 0;
  const podium = topUsers.slice(0, 3);

  return <div className="rank-page">
    <section className="dashboard-heading">
      <div><h1>Рейтинг учеников</h1><p>Баллы начисляются за тесты преподавателя.</p></div>
      <button type="button" className="secondary-button" onClick={refreshData} disabled={loading}><RefreshCw size={17} className={loading ? "spin-icon" : ""} /> Обновить</button>
    </section>

    {error ? <div className="error-panel" role="alert">
      <strong>Не удалось загрузить рейтинг</strong><p>{error}. Проверьте интернет и попробуйте снова.</p>
      <button type="button" className="primary-button" onClick={refreshData}>Попробовать снова</button>
    </div> : firstLoad ? <ListSkeleton rows={7} label="Загружаем рейтинг…" /> : <>
      {podium.length > 0 && <ol className="podium" aria-label="Первые три места">
        {podium.map((user, index) => <li className="podium-card" data-place={index + 1} key={user._id}>
          <span className="rank-place" data-place={index + 1}>{index + 1}</span>
          <Avatar src={user.avatar} username={user.username} size={64} />
          <strong>{user.username}</strong>
          <span className="podium-score">{user.rating ?? 0}<small> баллов</small></span>
          <span className="podium-meta">Тестов: {user.testsCompleted || 0}</span>
        </li>)}
      </ol>}

      <section className="panel" aria-busy={loading}>
        <div className="panel-head"><h2>Все участники</h2>{pagination.totalUsers > 0 && <span className="chip">{pagination.totalUsers}</span>}</div>
        {users.length > 0 ? <ol className={`rank-list ${loading ? "is-updating" : ""}`}>
          {users.map((user) => {
            const isMe = user._id === myId;
            return <li className={`rank-row ${isMe ? "is-me" : ""}`} key={user._id}>
              <span className="rank-place" data-place={user.globalRank}>{user.globalRank}</span>
              <Avatar src={user.avatar} username={user.username} size={42} />
              <span className="rank-copy"><strong>{user.username}</strong><small>Тестов: {user.testsCompleted || 0}</small></span>
              {isMe && <span className="chip chip-accent">Это вы</span>}
              <span className="rank-score">{user.rating ?? 0}<small> баллов</small></span>
            </li>;
          })}
        </ol> : <div className="empty-note"><Trophy size={26} /><strong>Участников пока нет</strong><span>Рейтинг появится после первого завершённого теста.</span></div>}

        {pagination.totalPages > 1 && <nav className="pager" aria-label="Страницы рейтинга">
          <button type="button" aria-label="Предыдущая страница" onClick={() => setPage(pagination.page - 1)} disabled={!pagination.hasPrev || loading}><ChevronLeft size={18} /></button>
          <span>{pagination.page} из {pagination.totalPages}</span>
          <button type="button" aria-label="Следующая страница" onClick={() => setPage(pagination.page + 1)} disabled={!pagination.hasNext || loading}><ChevronRight size={18} /></button>
        </nav>}
      </section>
    </>}
  </div>;
}
