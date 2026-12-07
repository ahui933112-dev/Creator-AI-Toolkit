import { must, fetchAll } from '../utils/db.js';

export function createDashboardService({ db, projects }) {
  const count = async (table, userId) => {
    const res = await db.from(table).select('id', { count: 'exact', head: true }).eq('user_id', userId);
    must(res);
    return res.count ?? 0;
  };
  return {
    // Every number is read from real rows.
    async get(userId) {
      const [savedProjects, favorites, logs, wallet, recent] = await Promise.all([
        count('projects', userId),
        count('favorites', userId),
        fetchAll((from, to) => db.from('usage_logs').select('generation_type,item_count').eq('user_id', userId).eq('status', 'success').range(from, to)),
        db.from('credit_wallets').select('balance').eq('user_id', userId).maybeSingle().then(must),
        projects.list(userId, { page: 1, limit: 6, sort: 'recent' }),
      ]);
      const sum = (type) => logs.filter((l) => l.generation_type === type).reduce((a, l) => a + (l.item_count ?? 0), 0);
      return {
        stats: {
          total_titles: sum('titles'), total_hooks: sum('hooks'), total_story_ideas: sum('story_idea'), total_series: sum('series'),
          saved_projects: savedProjects, favorites, generations: logs.length,
        },
        credit_balance: wallet?.balance ?? 0,
        recent_projects: recent.rows,
      };
    },
  };
}
