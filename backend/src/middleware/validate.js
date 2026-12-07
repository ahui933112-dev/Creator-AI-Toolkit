import { E } from '../utils/errors.js';

// validate({ body, query, params }) -> parsed values are available as req.valid.{body,query,params}
export function validate(schemas) {
  return (req, res, next) => {
    try {
      req.valid = req.valid || {};
      for (const part of ['params', 'query', 'body']) {
        if (!schemas[part]) continue;
        const result = schemas[part].safeParse(req[part] ?? {});
        if (!result.success) {
          throw E.validation('Invalid request', result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
        }
        req.valid[part] = result.data;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
