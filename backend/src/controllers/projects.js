import { send } from '../utils/http.js';

export function projectsController({ services }) {
  const { projects, entitlements } = services;
  const limits = async (req) => (await entitlements.getPlanContext(req.user.id)).limits;
  return {
    async list(req, res) {
      const { rows, meta } = await projects.list(req.user.id, req.valid.query);
      send(res, rows, meta);
    },
    async create(req, res) {
      send(res, await projects.create(req.user.id, req.valid.body, await limits(req)), undefined, 201);
    },
    async get(req, res) { send(res, await projects.getOne(req.user.id, req.valid.params.id)); },
    async update(req, res) { send(res, await projects.update(req.user.id, req.valid.params.id, req.valid.body)); },
    async remove(req, res) { send(res, await projects.remove(req.user.id, req.valid.params.id)); },
    async duplicate(req, res) {
      send(res, await projects.duplicate(req.user.id, req.valid.params.id, await limits(req)), undefined, 201);
    },
    async favorite(req, res) {
      await projects.setFavorite(req.user.id, req.valid.params.id, true);
      send(res, await projects.getOne(req.user.id, req.valid.params.id));
    },
    async unfavorite(req, res) {
      await projects.setFavorite(req.user.id, req.valid.params.id, false);
      send(res, await projects.getOne(req.user.id, req.valid.params.id));
    },
  };
}
