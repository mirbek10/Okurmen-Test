// Ключ участника теста: сервер выдаёт его при входе в тест и без него
// не показывает вопросы и не принимает ответы.
export function participantConfig() {
  let key = "";
  try {
    key = JSON.parse(localStorage.getItem("user") || "null")?.studentKey || "";
  } catch {
    // Повреждённая запись: сервер ответит, что участник не подключён.
  }
  return { headers: { "X-Student-Key": key } };
}
