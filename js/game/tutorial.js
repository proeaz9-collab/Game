// The first watch, taught step by step. Each step waits for the player to do the thing it describes.
export const STEPS = [
  { text: 'Це картинка оптико-електронної станції, скорочено ОЕС. Потягніть її, щоб оглянути небо.', hold: true, done: a => a.moved > 160 },
  { text: 'Прокрутіть коліщатко або натисніть «+», щоб збільшити картинку.', hold: true, done: a => a.cams.eo.z > 0 },
  { text: 'Промінь радара обходить коло за три секунди. Дочекайтеся червоної мітки й натисніть на неї.', done: a => a.sel && a.picked },
  { text: 'Натисніть «Навести ОЕС». Станція повернеться до цілі й триматиме її в кадрі.', done: a => a.cams.eo.track },
  { text: 'Увімкніть «Тепловізор» і збільште картинку: у дрона світиться двигун.', done: a => a.cams.eo.thermal && a.cams.eo.z > 2 },
  { text: 'Натисніть «Супровід». Що повніша смужка якості, то більший шанс влучити.', done: a => a.sel && a.sel.lock && a.sel.q > .7 },
  { text: 'Ціль летить низько й повільно, для неї є «Сокіл-М». Пуск!', done: a => a.sim.shots.length > 0 },
  { text: 'Натисніть «Ракета» вгорі й летіть поруч із нею.', done: a => a.view === 'shot' || a.sim.stats.killed > 0 },
  { text: 'Чекаємо на зустріч. Якщо буде промах, поверніться до ОЕС і пустіть ще одну.', done: a => a.sim.stats.killed + a.sim.stats.leaked > 0 },
  { text: 'Тепер із моря підходить крилата ракета. Вона ховається за обрієм і з\'явиться пізно. Супровід, «Сокіл-М», пуск.', start: a => a.hurry(), done: a => a.sim.stats.killed + a.sim.stats.leaked > 1 },
  { text: 'Остання ціль балістична: піднімається майже до космосу й падає на місто. Для неї потрібен «Беркут-Д». Пускайте, щойно на кнопці з\'явиться шанс.', start: a => a.hurry(), done: a => a.sim.stats.killed + a.sim.stats.leaked > 2 },
  { text: 'Вахту завершено. Далі буде рій, балістика й гіперзвук.', done: () => false },
];
/* The driving lesson: from the runway to the firing position, then a strike from the heavy machine */
const touch = () => matchMedia('(pointer:coarse)').matches, there = a => a.goal && Math.hypot(a.fleet.cur.e - a.goal.e, a.fleet.cur.n - a.goal.n) < a.goal.r, over = a => a.sim.stats.killed + a.sim.stats.leaked;
export const DRIVE = [
  { text: 'Це пускова установка, вона вже на колесах. Газ на W, гальмо й задній хід на S, кермо на A та D. Рушайте.', tap: 'Це пускова установка, вона вже на колесах. Ліворуч кермо, праворуч педалі. Рушайте.', done: a => a.fleet.cur.odo > 14 },
  { text: 'Жовта позначка показує вашу позицію. Тримайтеся ґрунтової дороги. Клавіша V пересаджує в кабіну й назад.', tap: 'Жовта позначка показує вашу позицію. Тримайтеся ґрунтової дороги. Кнопка «У кабіну» садить вас за кермо.', done: there },
  { text: 'Ви на місці. Зупиніться й натисніть «Розгорнути» або E: машина стане на опори й підніме контейнери.', tap: 'Ви на місці. Зупиніться й натисніть «Розгорнути»: машина стане на опори й підніме контейнери.', done: a => there(a) && a.fleet.cur.ready },
  { text: 'З моря суне «Шершень». Виберіть його на радарі, увімкніть «Супровід» і пускайте просто з машини: кнопка «Сокіл-М» або F.', tap: 'З моря суне «Шершень». Виберіть його на радарі, увімкніть «Супровід» і пускайте просто з машини кнопкою «Сокіл-М».', start: a => { a.goal = null; a.hurry(); }, done: a => a.sim.shots.length > 0 },
  { text: 'Ракета пішла. Чекаємо на зустріч, а якщо буде промах, пустіть ще одну.', done: a => over(a) > 0 },
  { text: 'Тепер важка машина. Гортайте машини стрілками біля назви або клавішею Q, доки не дійдете до «Віз-1» зі «Стожаром».', tap: 'Тепер важка машина. Гортайте машини стрілками біля назви, доки не дійдете до «Віз-1» зі «Стожаром».', done: a => a.fleet.cur.l.strike },
  { text: '«Віз» уже розгорнуто. Його ціль: ворожа платформа «Риф» за дев\'яносто кілометрів у морі. Пускайте «Стожар».', start: a => { a.fleet.cur.want || a.fleet.cur.deploy(true); }, done: a => a.sim.stats.strikes > 0 },
  { text: 'Натисніть «Ракета» вгорі й летіть поруч із нею аж до цілі.', done: a => a.view === 'shot' || a.sim.shots.some(s => s.strike && s.state !== 'fly') },
  { text: 'Щоб потопити платформу, треба два влучання. Поверніться до «Машини», перемкніться на «Віз-2» і пустіть гіперзвуковий «Перелесник».', done: a => a.sim.stats.sunk > 0 },
  { text: 'Платформу потоплено. Тепер ви вмієте воювати з коліс, а в місії «Удар у відповідь» таких платформ три.', start: a => { a.sim.lesson = false; }, done: () => false },
];
const LESSONS = { watch: STEPS, drive: DRIVE };
export class Tutorial {
  constructor(app, name = 'watch') { this.a = app; this.L = LESSONS[name]; this.i = -1; this.next(); }
  get hold() { const s = this.L[this.i]; return !!(s && s.hold); }
  next() { this.i++; this.wait = 0; const s = this.L[this.i]; if (!s) { this.off = true; return; } s.start && s.start(this.a); this.a.hud.tip(s.tap && touch() ? s.tap : s.text, this.i + 1, this.L.length); }
  update(dt) { if (this.off) return; const s = this.L[this.i]; if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this.next(); } else if (s.done(this.a)) { this.wait = .7; this.a.hud.tipDone(); this.a.audio.good(); } }
  stop() { this.off = true; this.a.hud.tip(null); if (this.a.sim.lesson) { this.a.sim.lesson = false; this.a.goal = null; this.a.hurry(); } }
}
