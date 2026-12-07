import { renderLibrary } from './library.js';

export const mount = (root, ctx) => renderLibrary(root, ctx, { favoritesOnly: true });
