// Contract tasks are titled "<client>: <service> — Deliverables". Older ones
// carry the contact person's name, newer ones the company name; these helpers
// strip whichever is there so the UI can show the company name instead.

/** The task's service part, without the leading "<client name>: ". */
export function taskServiceTitle(task) {
  const title = task?.title || "";
  const names = [task?.clientId?.companyName, task?.clientId?.clientName].filter(Boolean);
  const hit = names.find((n) => title.startsWith(`${n}: `));
  return hit ? title.slice(hit.length + 2) : title;
}

/** Company (falling back to the contact name) a contract task belongs to. */
export function taskCompanyName(task) {
  return task?.clientId?.companyName || task?.clientId?.clientName || "";
}

/** "<Company>: <service>" for contract tasks; the plain title otherwise. */
export function taskDisplayTitle(task) {
  const company = taskCompanyName(task);
  if (!task?.contractId || !company) return task?.title || "";
  return `${company}: ${taskServiceTitle(task)}`;
}
