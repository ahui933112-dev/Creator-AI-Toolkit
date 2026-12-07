import { createSettingsService } from './settings.js';
import { createCatalogService } from './catalog.js';
import { createEntitlementService } from './entitlements.js';
import { createCreditService } from './credits.js';
import { createUsageLogService } from './usageLog.js';
import { createAuditService } from './audit.js';
import { createProjectService } from './projects.js';
import { createDashboardService } from './dashboard.js';
import { createAiService } from './ai.js';
import { createGenerationService } from './generation.js';
import { createAdminService, createCrudService } from './admin.js';

/** Wires all services (dependency injection keeps everything testable). */
export function createServices({ env, db, provider, logger }) {
  const settings = createSettingsService(db);
  const catalog = createCatalogService(db);
  const entitlements = createEntitlementService({ db, catalog });
  const credits = createCreditService({ db });
  const usage = createUsageLogService({ db });
  const audit = createAuditService({ db, logger });
  const projects = createProjectService({ db });
  const dashboard = createDashboardService({ db, projects });
  const ai = createAiService({ provider, settings });
  const generation = createGenerationService({ catalog, settings, entitlements, credits, usage, ai, provider, logger });
  const admin = createAdminService({ db, env, provider, settings });
  const crud = {
    genres: createCrudService({ db, table: 'genres', orderBy: [['category', true], ['sort_order', true]], onChange: () => catalog.invalidate() }),
    subgenres: createCrudService({ db, table: 'subgenres', orderBy: [['genre_id', true], ['sort_order', true]], onChange: () => catalog.invalidate() }),
    presets: createCrudService({ db, table: 'story_presets', onChange: () => catalog.invalidate() }),
  };
  return { settings, catalog, entitlements, credits, usage, audit, projects, dashboard, ai, generation, admin, crud };
}
