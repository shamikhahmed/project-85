// Project 85 widget for the Scriptable app on iPhone. Updates by itself from your own P85 Sync server.
// First run: open it in Scriptable and tap play. It asks for your server address and key once and keeps
// both in the iPhone Keychain. Nothing secret is in this file.

const APP = 'https://shamikhahmed.github.io/project-85/';
const C = { bg: '#0B0D10', track: '#242B31', text: '#F4F6F1', muted: '#B8C0B8', lime: '#C4F36B', blue: '#8FB8FF', orange: '#FFA45C' };
const K_URL = 'p85-url';
const K_KEY = 'p85-key';
const num = (n) => new Font('AvenirNextCondensed-DemiBold', n);

async function setUp() {
  const a = new Alert();
  a.title = 'Project 85';
  a.message = 'Your sync server and key. They stay in this iPhone\'s Keychain.';
  a.addTextField('p85-sync.yourname.workers.dev', Keychain.contains(K_URL) ? Keychain.get(K_URL) : '');
  a.addSecureTextField('Key', '');
  a.addAction('Save');
  a.addCancelAction('Cancel');
  if ((await a.presentAlert()) !== 0) return false;
  const host = a.textFieldValue(0).trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const key = a.textFieldValue(1).trim();
  if (!host || !key) return false;
  Keychain.set(K_URL, host);
  Keychain.set(K_KEY, key);
  return true;
}

async function load() {
  const fm = FileManager.local();
  const file = fm.joinPath(fm.documentsDirectory(), 'p85-last.json');
  if (!Keychain.contains(K_KEY)) return { d: null, note: 'Open Scriptable to set up' };
  try {
    const r = new Request(`https://${Keychain.get(K_URL)}/v1/today`);
    r.headers = { Authorization: `Bearer ${Keychain.get(K_KEY)}` };
    r.timeoutInterval = 12;
    const d = await r.loadJSON();
    if (!d || !d.date) throw new Error('No figures');
    fm.writeString(file, JSON.stringify({ at: Date.now(), d }));
    return { d, note: null };
  } catch (e) {
    if (!fm.fileExists(file)) return { d: null, note: 'No connection yet' };
    const last = JSON.parse(fm.readString(file));
    const h = Math.round((Date.now() - last.at) / 3600000);
    return { d: last.d, note: h >= 24 ? `From ${Math.round(h / 24)} d ago` : h >= 1 ? `From ${h} h ago` : null };
  }
}

const dash = (v, f) => (v == null ? '–' : f ? f(v) : String(Math.round(v)));
const thousands = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');

function say(c, text, x, y, w, h, font, color, align) {
  c.setFont(font);
  c.setTextColor(new Color(color));
  if (align === 'c') c.setTextAlignedCenter();
  else if (align === 'r') c.setTextAlignedRight();
  else c.setTextAlignedLeft();
  c.drawTextInRect(text, new Rect(x, y, w, h));
}
function arc(c, x, y, r, from, to, width, color) {
  const p = new Path();
  const steps = Math.max(2, Math.ceil((to - from) * 90));
  const at = (k) => new Point(x + r * Math.sin(k * 2 * Math.PI), y - r * Math.cos(k * 2 * Math.PI));
  for (let i = 0; i <= steps; i++) {
    const q = at(from + ((to - from) * i) / steps);
    if (i) p.addLine(q);
    else p.move(q);
  }
  c.addPath(p);
  c.setStrokeColor(new Color(color));
  c.setLineWidth(width);
  c.strokePath();
  if (to - from >= 1) return;
  c.setFillColor(new Color(color));
  for (const k of [from, to]) {
    const q = at(k);
    c.fillEllipse(new Rect(q.x - width / 2, q.y - width / 2, width, width));
  }
}
function ring(c, x, y, r, width, value, of, color, text, size) {
  arc(c, x, y, r, 0, 1, width, C.track);
  if (value != null && value > 0) arc(c, x, y, r, 0, Math.min(0.999, Math.max(0.015, value / of)), width, color);
  say(c, text, x - r, y - size * 0.66, r * 2, size * 1.4, num(size), value == null ? C.muted : C.text, 'c');
}
function bar(c, x, y, w, value, of) {
  const part = (ww, color) => {
    const p = new Path();
    p.addRoundedRect(new Rect(x, y, ww, 5), 2.5, 2.5);
    c.addPath(p);
    c.setFillColor(new Color(color));
    c.fillPath();
  };
  part(w, C.track);
  if (value != null && of) part(Math.max(5, w * Math.min(1, value / of)), C.lime);
}

function draw(size, d, note) {
  const S = { small: [170, 170], medium: [364, 170], large: [364, 382] }[size] || [364, 170];
  const [W, H] = S;
  const c = new DrawContext();
  c.size = new Size(W, H);
  c.opaque = true;
  c.respectScreenScale = true;
  c.setFillColor(new Color(C.bg));
  c.fillRect(new Rect(0, 0, W, H));
  const x = d || {};
  const label = Font.mediumSystemFont(12);
  const load = dash(x.load, (v) => v.toFixed(1));
  if (size === 'small') {
    ring(c, 85, 60, 42, 9, x.recovery, 100, C.lime, dash(x.recovery), 40);
    say(c, note || 'Recovery', 10, 107, 150, 16, label, C.muted, 'c');
    say(c, `${dash(x.asleep_minutes, (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`)}`, 18, 128, 60, 24, num(19), C.blue);
    say(c, 'Sleep', 18, 149, 60, 13, Font.systemFont(10), C.muted);
    say(c, 'Steps', 82, 149, 70, 13, Font.systemFont(10), C.muted, 'r');
    say(c, dash(x.steps, thousands), 82, 128, 70, 24, num(19), C.text, 'r');
    return c.getImage();
  }
  [[66, x.recovery, 100, C.lime, dash(x.recovery), 'Recovery'], [182, x.sleep_score, 100, C.blue, dash(x.sleep_score), 'Sleep'], [298, x.load, 21, C.orange, load, 'Load']].forEach(([cx, v, of, color, text, name]) => {
    ring(c, cx, 56, 36, 8, v, of, color, text, 32);
    say(c, name, cx - 50, 97, 100, 16, label, C.muted, 'c');
  });
  const cells = (y, list) =>
    list.forEach(([name, value], i) => {
      const cw = (W - 40) / list.length;
      say(c, value, 20 + cw * i, y, cw - 6, 26, num(22), C.text);
      say(c, name, 20 + cw * i, y + 25, cw - 6, 16, Font.systemFont(11), C.muted);
    });
  cells(119, [['Weight, kg', dash(x.weight_kg, (v) => v.toFixed(1))], ['Steps', dash(x.steps, thousands)], ['Body age', dash(x.body_age, (v) => v.toFixed(1))]]);
  if (size === 'large') {
    say(c, x.session ? (x.session_done ? `${x.session} done` : x.session) : note || 'Today', 20, 184, W - 40, 26, Font.boldSystemFont(18), x.session_done ? C.lime : C.text);
    [['Steps', x.steps, x.steps_target, ''], ['Calories', x.calories, x.calories_target, ''], ['Protein', x.protein_g, x.protein_target_g, ' g']].forEach(([name, v, of, unit], i) => {
      const y = 222 + i * 38;
      say(c, name, 20, y, 120, 18, Font.systemFont(13), C.muted);
      say(c, v == null ? 'Not logged' : `${thousands(v)}${of ? ` of ${thousands(of)}` : ''}${unit}`, 140, y, W - 160, 18, Font.mediumSystemFont(13), C.text, 'r');
      bar(c, 20, y + 21, W - 40, v, of);
    });
    const left = x.weight_kg != null && x.weight_target_kg != null ? Math.max(0, x.weight_kg - x.weight_target_kg) : null;
    say(c, note || (left == null ? '' : left ? `${left.toFixed(1)} kg to go` : 'Goal weight reached'), 20, 344, W - 40, 18, Font.mediumSystemFont(13), C.lime);
  } else if (note) say(c, note, 20, 154, W - 40, 14, Font.systemFont(10), C.muted, 'r');
  return c.getImage();
}

async function widget(family) {
  const { d, note } = await load();
  const w = new ListWidget();
  w.url = APP;
  w.refreshAfterDate = new Date(Date.now() + 20 * 60000);
  if (family === 'accessoryInline') w.addText(`Recovery ${dash(d && d.recovery)}, ${dash(d && d.steps, thousands)} steps`);
  else if (family === 'accessoryCircular' || family === 'accessoryRectangular') {
    if (family === 'accessoryCircular') w.addAccessoryWidgetBackground = true;
    const t = w.addText(dash(d && d.recovery));
    t.font = Font.boldRoundedSystemFont(family === 'accessoryCircular' ? 24 : 20);
    if (family === 'accessoryCircular') t.centerAlignText();
    const s = w.addText(family === 'accessoryCircular' ? 'recovery' : `Recovery. ${dash(d && d.steps, thousands)} steps`);
    s.font = Font.systemFont(family === 'accessoryCircular' ? 8 : 13);
    s.minimumScaleFactor = 0.7;
    if (family === 'accessoryCircular') s.centerAlignText();
  } else {
    w.backgroundColor = new Color(C.bg);
    w.backgroundImage = draw(family, d, note);
  }
  return w;
}

if (config.runsInWidget) Script.setWidget(await widget(config.widgetFamily));
else if (await setUp() || Keychain.contains(K_KEY)) await (await widget('large')).presentLarge();
Script.complete();
