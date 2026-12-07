import { send } from '../utils/http.js';
import { E } from '../utils/errors.js';

const REQUEST_ID = /^[A-Za-z0-9._:-]{8,100}$/;

export function aiController({ services }) {
  const handle = (type) => async (req, res) => {
    const header = req.headers['x-request-id'];
    if (header !== undefined && !REQUEST_ID.test(String(header))) {
      throw E.validation('X-Request-Id must be 8-100 characters (letters, digits, . _ : -)');
    }
    const { data, meta } = await services.generation.run({
      type, userId: req.user.id, input: req.valid.body, requestId: header ? String(header) : undefined,
    });
    send(res, data, meta);
  };
  return { titles: handle('titles'), hooks: handle('hooks'), storyIdeas: handle('story_idea'), series: handle('series') };
}
