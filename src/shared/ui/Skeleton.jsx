// Скелетоны повторяют форму будущей страницы, поэтому при появлении данных
// ничего не прыгает. Стили — в App.css, раздел «Скелетоны».

export function Skeleton({ className = "", width, height }) {
  return <span aria-hidden="true" className={`skeleton ${className}`} style={{ width, height }} />;
}

function Loading({ label = "Загрузка…", className = "", children }) {
  return <div className={`skeleton-group ${className}`} role="status">
    <span className="visually-hidden">{label}</span>
    {children}
  </div>;
}

const times = (count, render) => Array.from({ length: count }, (_, index) => render(index));

function Rows({ count }) {
  return <div className="skeleton-rows">{times(count, (index) => <div className="skeleton-row" key={index}>
    <Skeleton width={44} height={44} />
    <span className="skeleton-lines"><Skeleton width={`${62 - (index % 3) * 12}%`} height={14} /><Skeleton width={`${38 - (index % 2) * 10}%`} height={11} /></span>
    <Skeleton width={54} height={20} />
  </div>)}</div>;
}

function Cards({ count }) {
  return <div className="practice-directions">{times(count, (index) => <div className="skeleton-card" key={index}>
    <Skeleton width={49} height={49} />
    <span className="skeleton-lines"><Skeleton width="55%" height={20} /><Skeleton width="90%" height={12} /><Skeleton width="40%" height={12} /></span>
  </div>)}</div>;
}

function Heading() {
  return <div className="skeleton-heading"><Skeleton width={110} height={12} /><Skeleton width="min(380px, 80%)" height={38} /><Skeleton width="min(460px, 95%)" height={14} /></div>;
}

function Stats() {
  return <div className="dashboard-overview">{times(3, (index) => <div className="overview-item" key={index}><Skeleton width="70%" height={12} /><Skeleton width={48} height={28} /></div>)}</div>;
}

export function ListSkeleton({ rows = 5, label }) {
  return <Loading label={label}><Rows count={rows} /></Loading>;
}

export function CardsSkeleton({ count = 4, label }) {
  return <Loading label={label}><Cards count={count} /></Loading>;
}

/** Содержимое раздела внутри кабинета: variant = "dashboard" | "cards" | "list". */
export function PageSkeleton({ variant = "list", label }) {
  return <Loading label={label}>
    <Heading />
    {variant === "dashboard" && <>
      <div className="dashboard-actions"><Skeleton className="skeleton-panel" /><Skeleton className="skeleton-panel" /></div>
      <Stats />
      <Rows count={3} />
    </>}
    {variant === "cards" && <><Skeleton className="skeleton-banner" /><Cards count={4} /></>}
    {variant === "list" && <><Stats /><Rows count={5} /></>}
  </Loading>;
}

/** Весь кабинет целиком: пока неизвестно, кто вошёл. */
export function PortalSkeleton({ label = "Загружаем ваш кабинет…" }) {
  return <div className="portal-shell">
    <aside className="portal-sidebar" aria-hidden="true">
      <span className="portal-brand"><img className="brand-logo" src="/okurmen-logo.svg" alt="" /></span>
      <div className="skeleton-nav">{times(6, (index) => <Skeleton key={index} height={20} width={`${80 - (index % 3) * 14}%`} />)}</div>
    </aside>
    <div className="portal-content">
      <div className="portal-topbar" aria-hidden="true"><span className="mobile-brand"><img className="brand-logo" src="/okurmen-logo.svg" alt="" /></span><Skeleton className="skeleton-topbar" width={120} height={16} /></div>
      <div className="portal-main"><PageSkeleton variant="dashboard" label={label} /></div>
    </div>
  </div>;
}

/** Страница с вопросом: тренировка и официальный тест. */
export function TestSkeleton({ label = "Загружаем вопросы…" }) {
  return <Loading label={label} className="skeleton-test">
    <div className="skeleton-test-bar"><Skeleton width="min(220px, 50%)" height={20} /><Skeleton width={84} height={34} /></div>
    <div className="skeleton-test-card">
      <Skeleton width={96} height={14} />
      <Skeleton width="92%" height={24} />
      <Skeleton width="64%" height={24} />
      <span className="skeleton-options">{times(4, (index) => <Skeleton key={index} height={62} />)}</span>
    </div>
    <p className="skeleton-caption" aria-hidden="true">{label}</p>
  </Loading>;
}

export function AdminSkeleton({ label }) {
  return <Loading label={label} className="skeleton-admin">
    <Skeleton height={118} />
    <div className="skeleton-metrics">{times(4, (index) => <Skeleton key={index} height={104} />)}</div>
    <Rows count={6} />
  </Loading>;
}

function AuthSkeleton() {
  return <Loading label="Загружаем страницу…" className="skeleton-auth">
    <img src="/okurmen-logo.svg" alt="" width="188" height="45" />
    <Skeleton width="70%" height={30} /><Skeleton height={48} /><Skeleton height={48} /><Skeleton height={48} />
  </Loading>;
}

/** Запасной экран, пока грузится код страницы: вид зависит от адреса. */
export function RouteSkeleton() {
  const path = window.location.pathname;
  if (path.startsWith("/admin")) return <AdminSkeleton label="Загружаем раздел…" />;
  if (/^\/(practice-test|student-test|rop-student-test)/.test(path)) return <TestSkeleton />;
  if (/^\/(user|teacher)\//.test(path)) return <PortalSkeleton />;
  return <AuthSkeleton />;
}
