// Prices and checks of one item
export const PALETTE = {
  white: ['Белый', '#F4F4F2'], black: ['Чёрный', '#1B1B1E'], red: ['Красный', '#E5322D'], blue: ['Синий', '#1F5BD8'],
  sky: ['Голубой', '#8CC7F5'], pink: ['Розовый', '#F7A8C4'], yellow: ['Жёлтый', '#F9C923'], green: ['Зелёный', '#1F9D5B'],
  sand: ['Песочный', '#E4CFAE'], lilac: ['Сиреневый', '#B79CF0'], orange: ['Оранжевый', '#FF7A2F'],
};
export const PEARLS = { white: 'Белые', black: 'Чёрные' };
export const isPair = (id) => id.startsWith('p-');

export function linePrice(cfg, it) {
  const base = isPair(it.id) ? cfg.pair.price : cfg.formats[it.format].price;
  return base + cfg.packs[it.pack].price;
}

/** Pearls for a wrist: loop = wrist + 12 mm of ease, minus the bead itself, 4 mm pearls. */
export const pearlCount = (wristCm, side = 12) => Math.floor((wristCm * 10 + 12 - side) / 4);

export function checkItem(cfg, names, beads, raw) {
  const it = { id: String(raw?.id ?? '') };
  const letter = Object.hasOwn(beads, it.id) && beads[it.id].char;
  if (!Object.hasOwn(names, it.id) && !letter) throw new Error('Такого рисунка нет');
  const n = isPair(it.id) ? 2 : 1;
  it.colors = [0, 1].slice(0, n).map((i) => {
    const [b, p] = raw.colors?.[i] ?? [];
    if (!Object.hasOwn(PALETTE, b) || !Object.hasOwn(PALETTE, p)) throw new Error('Выберите цвета');
    if (b === p) throw new Error('Цвет рисунка совпадает с цветом бусины');
    return [b, p];
  });
  it.format = n === 2 ? 'bracelet' : raw.format;
  if (!Object.hasOwn(cfg.formats, it.format)) throw new Error('Выберите, как носить');
  if (!Object.hasOwn(cfg.packs, raw.pack)) throw new Error('Выберите упаковку');
  it.pack = raw.pack;
  if (it.format === 'bracelet') {
    it.wrist = [0, 1].slice(0, n).map((i) => { const w = Number(raw.wrist?.[i]); if (!(w >= 12 && w <= 23)) throw new Error('Обхват запястья: от 12 до 23 см'); return w; });
    it.pearls = [0, 1].slice(0, n).map((i) => { const c = raw.pearls?.[i]; if (!Object.hasOwn(PEARLS, c)) throw new Error('Выберите цвет бусин'); return c; });
  }
  it.qty = Math.floor(Number(raw.qty ?? 1));
  if (!(it.qty >= 1 && it.qty <= 50)) throw new Error('Количество: от 1 до 50');
  return it;
}
export const skus = (id) => (isPair(id) ? [id + '-L', id + '-R'] : [id]);
