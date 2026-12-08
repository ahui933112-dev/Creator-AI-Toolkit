import { h } from '../dom.js';
import { LANGS, getLang, setLang } from '../i18n/index.js';

/** Small language selector (ລາວ / ไทย / English). Used in the app shell and on the auth page. */
export function langSwitch() {
  const sel = h('select', { class: 'lang-select', 'aria-label': 'Language', onChange: (e) => setLang(e.target.value) },
    LANGS.map((l) => h('option', { value: l.code, selected: l.code === getLang() }, l.label)));
  return h('div', { class: 'lang-switch' }, sel);
}
