import { beforeEach, afterEach, describe, expect, jest, test } from '@jest/globals';
import express from '../../backend/node_modules/express/index.js';
import supertest from 'supertest';
import SeasonalTheme from '../../backend/src/models/SeasonalTheme.js';
import WebsiteSettings from '../../backend/src/models/WebsiteSettings.js';
import router, { publicTheme, turnOffTheme } from '../../backend/src/routes/theme.routes.js';
import { presetConfig } from '../../shared/seasonalThemes.js';
import { TopLineAnimation } from '../../backend/src/models/TopLineAnimation.js';
import storageService from '../../backend/src/services/storage/storage.service.js';
const id = '507f1f77bcf86cd799439011';
let themes; let settings; let request;
beforeEach(() => {
  themes = []; settings = {};
  jest.spyOn(SeasonalTheme, 'find').mockImplementation(() => ({ lean: async () => themes.filter(t => !t.archived).map(t => t.toObject()), sort: () => ({ lean: async () => themes.map(t => t.toObject()) }) }));
  jest.spyOn(SeasonalTheme, 'findById').mockImplementation(async key => themes.find(t => String(t._id) === String(key)) || null);
  jest.spyOn(SeasonalTheme, 'create').mockImplementation(async data => { const theme = new SeasonalTheme({ ...data, ...(themes.length ? {} : { _id: id }) }); themes.push(theme); return theme; });
  jest.spyOn(SeasonalTheme, 'findOneAndUpdate').mockImplementation(async (filter, update) => { const theme = themes.find(t => String(t._id) === String(filter._id) && t.revision === filter.revision); if (!theme) return null; theme.set(update.$set); theme.revision += update.$inc?.revision || 0; return theme; });
  jest.spyOn(WebsiteSettings, 'findOne').mockImplementation(() => ({ lean: async () => settings }));
  jest.spyOn(WebsiteSettings, 'findOneAndUpdate').mockImplementation(async (filter, update) => { Object.assign(settings, update.$set); return settings; });
  jest.spyOn(WebsiteSettings, 'updateOne').mockImplementation(async (filter, update) => { if (String(settings.activeThemeId) === String(filter.activeThemeId)) Object.assign(settings, update.$set); return settings; });
  const app = express(); app.use(express.json());
  // Authentication is tested on the real app in coreBehavior.api.test; this fixture isolates CMS persistence.
  app.use((req, res, next) => { req.user = { _id: id }; next(); });
  app.post('/themes/turn-off', turnOffTheme); app.use('/themes', router); app.get('/content/theme', publicTheme);
  app.use((err, req, res, next) => res.status(err.statusCode || 500).json({ message: err.message }));
  request = supertest(app);
});
afterEach(() => jest.restoreAllMocks());
const payload = () => ({ name: 'Diwali', draft: presetConfig('diwali'), schedule: { enabled: false, startAt: null, endAt: null, priority: 0 }, revision: 0 });
const live = async () => (await request.get('/content/theme')).body.data.theme;
const at = minutes => new Date(Date.now() + minutes * 60000).toISOString();
describe('theme CMS lifecycle', () => {
  test('a draft stays private until applied, and later edits stay private until applied again', async () => {
    expect((await request.post('/themes').send(payload())).status).toBe(201);
    expect(await live()).toMatchObject({ id: null, config: null });
    const applied = await request.post(`/themes/${id}/apply`).send({ revision: 0 });
    expect(applied.status).toBe(200); expect(applied.body.data.active).toMatchObject({ id, source: 'manual' });
    const edited = payload(); edited.revision = 1; edited.draft.colors.page = '#ffeedd'; edited.draft.design.corners = 'round';
    expect((await request.put(`/themes/${id}`).send(edited)).status).toBe(200);
    const response = await request.get('/content/theme');
    expect(response.headers['cache-control']).toBe('no-store'); expect(response.body.data.theme.draft).toBeUndefined();
    expect(response.body.data.theme.config).toEqual(presetConfig('diwali'));
    expect((await request.post(`/themes/${id}/apply`).send({ revision: 2 })).status).toBe(200);
    expect((await live()).config).toMatchObject({ colors: { page: '#ffeedd' }, design: { corners: 'round' } });
  });
  test('decorations and the big moment reach the store only after applying, and need existing animations', async () => {
    const draft = { ...presetConfig('christmas'), items: [{ id: 'one', kind: 'lottie', value: 'c'.repeat(64), name: 'Moon', area: 'page', pages: 'home', motion: 'float', desktop: { spot: 'hero', x: 20, y: 30, size: 120, rotate: 0 }, phone: null, showOnPhone: true }] };
    const stored = jest.spyOn(TopLineAnimation, 'countDocuments').mockResolvedValue(0);
    expect((await request.post('/themes').send({ ...payload(), draft })).status).toBe(400); expect(themes).toHaveLength(0);
    stored.mockResolvedValue(1);
    expect((await request.post('/themes').send({ ...payload(), draft })).status).toBe(201); expect((await live()).config).toBeNull();
    expect((await request.post(`/themes/${id}/apply`).send({ revision: 0 })).status).toBe(200);
    expect((await live()).config).toMatchObject({ items: draft.items, moment: { scene: 'santa', seconds: 3 } });
  });
  test('a theme without uploads applies even when the database dropped the empty assets object', async () => {
    await request.post('/themes').send({ ...payload(), draft: presetConfig('custom') });
    delete themes[0].draft.assets;
    expect((await request.post(`/themes/${id}/apply`).send({ revision: 0 })).status).toBe(200);
    expect((await live()).config).toEqual(presetConfig('custom'));
  });
  test('stale saves and applies receive 409 without overwriting newer edits', async () => {
    await request.post('/themes').send(payload()); await request.put(`/themes/${id}`).send(payload());
    expect((await request.put(`/themes/${id}`).send(payload())).status).toBe(409);
    expect((await request.post(`/themes/${id}/apply`).send({ revision: 0 })).status).toBe(409);
    expect((await live()).id).toBeNull();
  });
  test('a saved schedule runs by itself, can be turned off, and shows again when saved again', async () => {
    const data = payload(); data.schedule = { enabled: true, startAt: at(-1), endAt: at(60), priority: 10 };
    await request.post('/themes').send(data); await request.post(`/themes/${id}/publish`).send({ revision: 0 });
    expect(await live()).toMatchObject({ id, source: 'schedule', nextChangeAt: data.schedule.endAt });
    await new Promise(resolve => setTimeout(resolve, 5));
    expect((await request.post('/themes/turn-off').send({})).body.data.active.id).toBeNull();
    expect((await live()).id).toBeNull();
    await new Promise(resolve => setTimeout(resolve, 5));
    await request.post(`/themes/${id}/publish`).send({ revision: 1 }); expect((await live()).id).toBe(id);
  });
  test('a theme whose schedule already ended cannot be applied by accident', async () => {
    const data = payload(); data.schedule = { enabled: true, startAt: at(-60), endAt: at(-1), priority: 0 };
    await request.post('/themes').send(data);
    expect((await request.post(`/themes/${id}/apply`).send({ revision: 0 })).status).toBe(400);
    expect((await live()).id).toBeNull();
  });
  test('themes saved with the retired designs never reach the store until they are reapplied', async () => {
    const old = { colors: { primary: '#800020' }, assets: { header: { url: 'https://images.example/top.png' }, footer: { url: 'https://images.example/mine.png' }, background: { url: '/theme-assets/diwali/section-background.png' } } };
    themes.push(new SeasonalTheme({ _id: id, name: 'Old Diwali', preset: 'diwali', draft: old, published: old, publishedAt: new Date() })); settings.activeThemeId = id;
    expect(await live()).toMatchObject({ id: null, config: null });
    expect((await request.post(`/themes/${id}/apply`).send({ revision: 0 })).status).toBe(200);
    expect((await live()).config).toEqual({ ...presetConfig('diwali'), assets: { footer: { url: 'https://images.example/mine.png' } } });
  });
  test('invalid payloads, actions and resource IDs receive actionable 400s', async () => {
    expect((await request.post('/themes').send({})).status).toBe(400);
    const unsafe = payload(); unsafe.draft.colors.main = 'red;}body{display:none'; expect((await request.post('/themes').send(unsafe)).status).toBe(400);
    expect((await request.get('/themes/bad-id')).status).toBe(400);
    await request.post('/themes').send(payload()); expect((await request.post(`/themes/${id}/archive`).send({ revision: 0 })).status).toBe(400);
  });
  test('duplicates are private drafts with scheduling disabled', async () => {
    await request.post('/themes').send(payload()); await request.post(`/themes/${id}/publish`).send({ revision: 0 });
    const copy = await request.post(`/themes/${id}/duplicate`).send({ revision: 1 });
    expect(copy.status).toBe(201); expect(copy.body.data.theme._id).not.toBe(id); expect(copy.body.data.theme.published).toBeUndefined(); expect(copy.body.data.theme.schedule.enabled).toBe(false);
  });
  test('only the background and bottom line accept pictures; unsafe files are rejected', async () => {
    await request.post('/themes').send(payload());
    const upload = jest.spyOn(storageService, 'uploadFile').mockResolvedValue({ url: 'https://images.example/diya.webp', publicId: 'cms/themes/diya' });
    const send = (slot, filename, contentType) => request.post(`/themes/${id}/assets/${slot}`).attach('file', Buffer.from('<svg />'), { filename, contentType });
    for (const slot of ['background', 'footer']) { const response = await send(slot, 'diya.png', 'image/png'); expect(response.status).toBe(200); expect(response.body.data.asset).toEqual({ url: 'https://images.example/diya.webp', publicId: 'cms/themes/diya' }); }
    expect((await send('footer', 'diya.svg', 'image/svg+xml')).status).toBe(200); expect(upload).toHaveBeenCalledTimes(3);
    expect(themes[0].draft.assets || {}).toEqual({});
    expect((await send('header', 'diya.png', 'image/png')).status).toBe(400);
    expect((await send('footer', 'diya.js', 'application/javascript')).status).toBe(400); expect(upload).toHaveBeenCalledTimes(3);
  });
});
