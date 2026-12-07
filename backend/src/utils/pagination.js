export function pageRange({ page = 1, limit = 20 }) {
  const from = (page - 1) * limit;
  return { from, to: from + limit - 1 };
}

export function pageMeta({ page = 1, limit = 20 }, total) {
  return { page, limit, total: total ?? 0 };
}
