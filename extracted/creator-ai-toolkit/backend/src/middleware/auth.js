import { E } from '../utils/errors.js';
import { must } from '../utils/db.js';

const PROFILE_COLUMNS = 'id,email,display_name,role,is_suspended,preferences,created_at';

/**
 * Authentication / authorisation middleware factory.
 * Tokens are verified by Supabase Auth; the profile (role, suspension) is always read from the database.
 */
export function createAuthMiddleware({ db, services }) {
  async function authenticate(req) {
    const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || '');
    if (!match) return null;
    const { data, error } = await db.auth.getUser(match[1]);
    if (error || !data?.user) return null;
    const profile = must(await db.from('profiles').select(PROFILE_COLUMNS).eq('id', data.user.id).maybeSingle());
    if (!profile) return null;
    return { user: { id: data.user.id, email: data.user.email ?? profile.email }, profile };
  }

  const requireAuth = async (req, res, next) => {
    try {
      const auth = await authenticate(req);
      if (!auth) throw E.unauthenticated();
      if (auth.profile.is_suspended) throw E.suspended();
      req.user = auth.user;
      req.profile = auth.profile;
      const maintenance = await services.settings.get('maintenance');
      if (maintenance?.enabled && auth.profile.role !== 'admin') throw E.maintenance(maintenance.message);
      next();
    } catch (err) {
      next(err);
    }
  };

  // For public endpoints that adapt to the user when a valid token is present. Invalid tokens are ignored.
  const optionalAuth = async (req, res, next) => {
    try {
      if (req.headers.authorization) {
        const auth = await authenticate(req).catch(() => null);
        if (auth && !auth.profile.is_suspended) {
          req.user = auth.user;
          req.profile = auth.profile;
        }
      }
      next();
    } catch (err) {
      next(err);
    }
  };

  const requireAdmin = (req, res, next) => {
    if (req.profile?.role !== 'admin') return next(E.forbidden('Administrator access required'));
    return next();
  };

  return { requireAuth, optionalAuth, requireAdmin };
}
