/**
 * Public website data, read the same way the website reads it (no password, published rows only):
 *   registration script  ?type=content&name=all  → { data: { areas, coaches, gallery } }
 *   feedback script      ?type=feedback          → { items } (Visible reviews only)
 *   each script          (no parameters)         → health check
 */
import { CONFIG } from '../config.js?v=9';
import { state, emit } from '../state.js?v=9';
import { getJson, errorText } from './api.js?v=9';

const listOf = (json) => (Array.isArray(json) ? json : json?.items || json?.data || []);

async function health(key, url) {
  state.pub.health[key] = { status: 'checking' };
  emit('public');
  try {
    const json = await getJson(url);
    state.pub.health[key] = { status: 'ok', info: json };
  } catch {
    state.pub.health[key] = { status: 'down' };
  }
  emit('public');
}

async function content() {
  try {
    const json = await getJson(CONFIG.SITE_API_URL, { type: 'content', name: 'all' });
    const data = json.data || {};
    state.pub.areas = data.areas || [];
    state.pub.coaches = data.coaches || [];
    state.pub.gallery = data.gallery || [];
    state.pub.texts = data.texts || [];
    delete state.pub.errors.content;
  } catch (err) {
    state.pub.errors.content = errorText(err);
    state.pub.areas = state.pub.areas || [];
    state.pub.coaches = state.pub.coaches || [];
    state.pub.gallery = state.pub.gallery || [];
  }
  emit('public');
}

async function reviews() {
  try {
    state.pub.reviews = listOf(await getJson(CONFIG.FEEDBACK_API_URL, { type: 'feedback' }));
    delete state.pub.errors.reviews;
  } catch (err) {
    state.pub.errors.reviews = errorText(err);
    state.pub.reviews = state.pub.reviews || [];
  }
  emit('public');
}

/** Loads everything in parallel; each part reports its own error and never blocks the others. */
export function loadPublic() {
  return Promise.all([
    content(),
    reviews(),
    health('chatbot', CONFIG.CHATBOT_API_URL),
    health('site', CONFIG.SITE_API_URL),
    health('feedback', CONFIG.FEEDBACK_API_URL),
  ]);
}
