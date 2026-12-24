import { linePrice, checkItem, isPair, skus, pearlCount } from '/pricing.mjs';
import { viewer } from '/bead3d.js';

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const [k, v] of Object.entries(props.attr ?? {})) e.setAttribute(k, v); e.append(...kids); return e; };
const som = (n) => `${Math.round(n).toLocaleString('ru-RU')} сом`;
const [shop, { names, beads }] = await Promise.all([fetch('/shop.json').then((r) => r.json()), fetch('/beads.json').then((r) => r.json())]);
const hex = (c) => shop.palette[c][1];
const nameOf = (id) => names[id].name;
const LOOK = { 'p-heart': 'white red|white red', heart: 'white red', bolt: 'black yellow', face: 'white black' };
const look = (id) => LOOK[id].split('|').map((c) => c.split(' '));

// ---------- flat icon from the same outlines ----------
const path = (b) => b.shapes.map((s) => [s.o, ...s.h].map((r) => 'M' + r.map((p) => `${p[0]} ${-p[1]}`).join('L') + 'Z').join('')).join('');
function svg(list, colors) {
  const w = list.reduce((s, b) => s + b.side, 0), S = list[0].side; let x = 0, h = '';
  list.forEach((b, i) => { const c = x + S / 2; h += (colors ? `<rect x="${x}" width="${S}" height="${S}" rx="2.4" fill="${colors[i][0]}"/>` : '') + `<path transform="translate(${c} ${S / 2})" fill="${colors ? colors[i][1] : 'currentColor'}" fill-rule="evenodd" d="${path(b)}"/>`; x += S; });
  const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 ${w} ${S}" aria-hidden="true">${h}</svg>`; return t.content.firstChild;
}

// ---------- state ----------
const st = { id: 'heart', colors: look('heart'), format: 'bracelet', wrist: [16, 18], pearls: ['white', 'black'], pack: 'kraft', qty: 1 };
let cart = []; try { cart = JSON.parse(localStorage.getItem('cart') ?? '[]').filter((i) => { try { checkItem(shop, names, beads, i); return true; } catch { return false; } }); } catch { /* storage closed */ }
const saveCart = () => { try { localStorage.setItem('cart', JSON.stringify(cart)); } catch { /* storage closed */ } };

let v = null; try { v = viewer($('#view')); } catch { $('.stage').hidden = true; }

function choose(id, scroll, colors) {
  st.id = id; st.colors = colors ? structuredClone(colors) : look(id); st.pack = isPair(id) ? 'gift' : 'kraft'; if (isPair(id)) st.pearls = ['black', 'white']; else st.pearls[0] = id === 'bolt' ? 'black' : 'white';
  $('#addErr').textContent = ''; render(); if (scroll) $('#builder').scrollIntoView();
}
function press(box, list, cur, pick) { box.replaceChildren(...list.map(([k, label]) => el('button', { type: 'button', onclick: () => pick(k), attr: { 'aria-pressed': k === cur } }, label))); }

function render() {
  const pair = isPair(st.id), n = pair ? 2 : 1;
  for (const b of $('#pics').children) b.setAttribute('aria-pressed', b.dataset.id === st.id);
  $('#fmtBox').hidden = pair;
  press($('#fmt'), Object.entries(shop.formats).map(([k, f]) => [k, `${f.name}, ${som(f.price)}`]), st.format, (k) => { st.format = k; render(); });
  press($('#packs'), Object.entries(shop.packs).map(([k, p]) => [k, p.price ? `${p.name}, +${som(p.price)}` : p.name]), st.pack, (k) => { st.pack = k; render(); });
  const sides = $('#sides'); sides.classList.toggle('two', pair);
  const keep = document.activeElement?.id;
  sides.replaceChildren(...Array.from({ length: n }, (_, i) => {
    const sw = (which, title) => el('fieldset', {}, el('legend', { textContent: title }), el('div', { className: 'sw' }, ...Object.entries(shop.palette).map(([k, [nm, h]]) => el('button', { type: 'button', title: nm, disabled: st.colors[i][1 - which] === k, onclick: () => { st.colors[i][which] = k; render(); }, attr: { style: `--c:${h}`, 'aria-label': nm, 'aria-pressed': st.colors[i][which] === k } }))));
    const box = el('div', { className: 'form' }, ...(pair ? [el('h3', { textContent: i ? 'Правый браслет' : 'Левый браслет' })] : []), sw(0, 'Цвет бусины'), sw(1, 'Цвет рисунка'));
    if (pair || st.format === 'bracelet') {
      const p = el('div', { className: 'opt' }); press(p, Object.entries(shop.pearls), st.pearls[i], (k) => { st.pearls[i] = k; render(); });
      const out = el('span', { className: 'num', textContent: `${st.wrist[i]} см` });
      const r = el('input', { type: 'range', id: `wrist${i}`, min: 13, max: 22, step: 0.5, value: st.wrist[i], oninput: () => { st.wrist[i] = +r.value; out.textContent = `${String(r.value).replace('.', ',')} см`; show(); } });
      box.append(el('fieldset', {}, el('legend', { textContent: 'Бусины вокруг' }), p), el('div', {}, el('label', { className: 'lbl', htmlFor: r.id }, 'Обхват запястья: ', out), r));
    }
    return box;
  }));
  if (keep) document.getElementById(keep)?.focus();
  $('#price').textContent = som(linePrice(shop, st)); show();
}
function show() {
  const list = skus(st.id).map((s) => beads[s]);
  v?.show({ beads: list, colors: st.colors.map((c) => c.map(hex)), format: st.format, pearls: st.pearls, counts: list.map((b, i) => pearlCount(st.wrist[i], b.side)) });
}

// ---------- catalogue ----------
// Each card is a photo of the real thing; the second photo shows it worn and appears under the mouse
const WORN = { 'p-heart': 'hero-tall', heart: 'wear-pearls', bolt: 'wear-cord', face: 'wear-keys' };
const min = Math.min(...Object.values(shop.formats).map((f) => f.price)), priceOf = (id) => isPair(id) ? `Пара, ${som(shop.pair.price)}` : `от ${som(min)}`;
$('#grid').append(...Object.keys(names).map((id) => el('button', { className: 'item', onclick: () => choose(id, true) },
  el('span', { className: 'ph' }, el('img', { src: `/img/photo/card-${id}.webp`, alt: '', width: 1080, height: 1350, loading: 'lazy' }), el('img', { src: `/img/photo/${WORN[id]}.webp?v=2`, alt: '', className: 'worn', loading: 'lazy' })),
  el('b', { textContent: names[id].name }), el('span', { textContent: priceOf(id) }))));
$('#pics').append(...Object.keys(names).map((id) => { const b = el('button', { type: 'button', className: 'pic', onclick: () => choose(id) }, el('img', { src: `/img/photo/thumb-${id}.webp`, alt: '', width: 400, height: 400 }), el('span', { textContent: names[id].name })); b.dataset.id = id; return b; }));
for (const b of $('#zoom').children) b.onclick = () => { for (const c of $('#zoom').children) c.setAttribute('aria-pressed', c === b); v?.zoom(b.dataset.z); };
document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => choose(b.dataset.go, true); });

// ---------- what opens (examples) ----------
const OPEN = [
  ['Письмо', 'Текст и фото для одного человека', () => [el('h3', { textContent: 'Прочитай, когда скучно' }), el('p', { textContent: 'Я сейчас тоже думаю о тебе. Вечером идём есть лагман.' }), el('p', { className: 'muted', textContent: 'пример письма' })]],
  ['Дни вместе', 'Счётчик, который растёт сам', () => [el('div', { className: 'big num', textContent: '365' }), el('p', { textContent: 'дней вместе' }), el('p', { className: 'muted', textContent: 'пример счётчика' })]],
  ['Профиль', 'LinkedIn, Instagram, портфолио', () => [el('h3', { textContent: 'Сразу открывается ваша страница' }), el('p', { textContent: 'Любая ссылка. Удобно на встречах вместо визитки.' })]],
  ['Песня', 'Ваш трек в любом сервисе', () => [el('h3', { textContent: 'Сразу открывается песня' }), el('p', { textContent: 'Вставьте ссылку на трек, плейлист или видео.' })]],
  ['Контакт', 'Для питомца, ребёнка, ключей', () => [el('h3', { textContent: 'Меня зовут Барсик' }), el('p', { textContent: 'Я потерялся. Позвоните хозяину.' }), el('span', { className: 'btn', textContent: 'Позвонить' }), el('p', { className: 'muted', textContent: 'пример карточки' })]],
];
function openTab(i) {
  $('#openPick').replaceChildren(...OPEN.map(([t, d], k) => el('button', { onclick: () => openTab(k), attr: { role: 'tab', 'aria-selected': k === i } }, el('span', {}, el('b', { textContent: t }), el('span', { className: 'muted', textContent: d })))));
  $('#openScreen').replaceChildren(...OPEN[i][2]());
}

// ---------- cart ----------
const describe = (i) => [isPair(i.id) ? 'Два браслета' : shop.formats[i.format].name, i.wrist ? i.wrist.map((w) => `${w} см`).join(' и ') : '', shop.packs[i.pack].name].filter(Boolean).join(', ');
function drawCart() {
  $('#cartN').textContent = cart.reduce((s, i) => s + i.qty, 0);
  $('#lines').replaceChildren(...(cart.length ? cart.map((i, k) => el('div', { className: 'li' }, el('div', { className: 'mini' + (isPair(i.id) ? ' two' : '') }, ...skus(i.id).map((s, n) => svg([beads[s]], [i.colors[n].map(hex)]))),
    el('div', {}, el('b', { textContent: nameOf(i.id) }), el('div', { className: 'muted', textContent: describe(i) }), el('button', { className: 'link', textContent: 'Убрать', onclick: () => { cart.splice(k, 1); saveCart(); drawCart(); } })),
    el('div', { attr: { style: 'text-align:right' } }, el('div', { className: 'num', textContent: som(linePrice(shop, i) * i.qty) }), el('input', { type: 'number', min: 1, max: 50, value: i.qty, attr: { 'aria-label': 'Количество', style: 'width:84px;margin-top:6px' }, onchange: (e) => { i.qty = Math.min(50, Math.max(1, Math.floor(+e.target.value) || 1)); saveCart(); drawCart(); } }))))
    : [el('p', { textContent: 'Пока пусто. Выберите рисунок и соберите свой.' })]));
  $('#order').hidden = !cart.length; const d = shop.delivery[$('#odel').value];
  $('#total').textContent = som(cart.reduce((s, i) => s + linePrice(shop, i) * i.qty, 0) + (d?.price ?? 0)); $('#addrBox').hidden = $('#odel').value === 'pickup';
}
$('#odel').append(...Object.entries(shop.delivery).map(([k, d]) => el('option', { value: k, textContent: d.price ? `${d.name}, ${som(d.price)}` : d.name })));
$('#odel').onchange = drawCart; $('#payNote').textContent = shop.payment;
// the showcase (export.mjs) has no server to keep orders: they go to WhatsApp, and without a number the form stays closed
if (shop.showcase) {
  $('#ophone').parentElement.hidden = true;
  if (shop.whatsapp) $('#payNote').textContent = 'Откроется WhatsApp с готовым сообщением, останется его отправить.';
  else { for (const e of $('#order').children) if (!e.matches('.sum, #payNote')) e.hidden = true; $('#payNote').textContent = 'Приём заказов скоро откроется. Корзина сохранится на этом устройстве.'; }
}
function chatOrder(f) {
  const d = Object.fromEntries(new FormData(f)), to = shop.delivery[d.delivery], name = d.name.trim(), address = d.address.trim();
  if (!name) throw new Error('Заполните поле «Имя»'); if (d.delivery !== 'pickup' && !address) throw new Error('Заполните поле «Адрес»');
  const colors = (i) => i.colors.map((c) => c.map((k) => shop.palette[k][0].toLowerCase()).join(' + ')).join(' и '), pearls = (i) => i.pearls ? `, бусины вокруг: ${i.pearls.map((k) => shop.pearls[k].toLowerCase()).join(' и ')}` : '';
  const text = ['Здравствуйте! Хочу заказать:', ...cart.map((i, k) => `${k + 1}. ${nameOf(i.id)} (${colors(i)}), ${describe(i)}${pearls(i)}, ${i.qty} шт., ${som(linePrice(shop, i) * i.qty)}`), `Доставка: ${to.name}${address && d.delivery !== 'pickup' ? `, ${address}` : ''}`, `Итого: ${$('#total').textContent}`, `Имя: ${name}`, ...(d.comment.trim() ? [`Комментарий: ${d.comment.trim()}`] : [])].join('\n');
  location.href = `https://wa.me/${shop.whatsapp}?text=${encodeURIComponent(text)}`;
}
const dlg = $('#cart'), openCart = () => { drawCart(); dlg.showModal(); };
$('#cartBtn').onclick = openCart; $('#closeCart').onclick = () => dlg.close(); dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
$('#add').onclick = () => { try { const i = checkItem(shop, names, beads, structuredClone(st)); const same = cart.find((c) => JSON.stringify({ ...c, qty: 0 }) === JSON.stringify({ ...i, qty: 0 })); if (same) same.qty++; else cart.push(i); saveCart(); $('#addErr').textContent = ''; openCart(); } catch (e) { $('#addErr').textContent = e.message; } };
$('#order').addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.target, b = f.querySelector('[type=submit]'); b.disabled = true; $('#orderErr').textContent = '';
  if (shop.showcase) { try { chatOrder(f); } catch (x) { $('#orderErr').textContent = x.message; } b.disabled = false; return; }
  try {
    const r = await fetch('/api/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...Object.fromEntries(new FormData(f)), items: cart }) }), d = await r.json();
    if (!r.ok) throw new Error(d.error); cart = []; saveCart(); location.href = `/order/${d.id}?k=${d.key}`;
  } catch (x) { $('#orderErr').textContent = x instanceof TypeError ? 'Нет связи. Заказ не отправлен, попробуйте ещё раз.' : x.message; b.disabled = false; }
});

const shot = (img, title, text) => el('figure', {}, el('img', { src: `/img/photo/${img}.webp?v=2`, alt: title, loading: 'lazy' }), el('b', { textContent: title }), el('p', { textContent: text }));
$('#wearShots').append(...[['wear-pearls', 'bracelet'], ['wear-cord', 'cord'], ['wear-keys', 'key'], ['wear-strap', 'strap']].map(([i, k]) => shot(i, shop.formats[k].name, som(shop.formats[k].price))));
$('#packShots').append(...Object.entries(shop.packs).map(([k, p]) => shot(`pack-${k}`, p.name, p.price ? `+${som(p.price)}` : 'Входит в цену')));
openTab(0); choose('heart'); drawCart();
$('#form').addEventListener('submit', (e) => e.preventDefault());

// ---------- the film ----------
if (document.documentElement.classList.contains('film')) {
  const { film } = await import('/film.js'), words = [...document.querySelectorAll('.word')], top = $('.top'), hint = $('#hint'); let touched = false, pick = null;
  // four pictures fall in many colours; tapping a bead takes its picture and its colours to the builder
  const MIX = { heart: ['white red', 'pink red', 'red white', 'black pink', 'yellow red', 'sky white', 'lilac white', 'blue pink'], bolt: ['black yellow', 'yellow black', 'blue yellow', 'white orange', 'orange white', 'green yellow', 'red yellow'], face: ['white black', 'yellow black', 'pink red', 'black white', 'blue white', 'green white', 'lilac black', 'orange black', 'sky blue'] };
  const fall = []; for (let i = 0; i < 9; i++) for (const id of ['face', 'heart', 'bolt']) if (MIX[id][i]) fall.push({ id, sku: id, colors: [MIX[id][i].split(' ')] });
  const say = (i) => { pick = i === null ? null : fall[i]; $('#take').hidden = !pick; if (pick) { $('#take').textContent = `Собрать: ${names[pick.id].name}`; $('#picked').textContent = `${names[pick.id].name}. От ${som(min)}`; } };
  const solid = () => { const end = $('.after').getBoundingClientRect().top; top.classList.toggle('solid', end < innerHeight * 0.6); }; addEventListener('scroll', solid, { passive: true }); solid();
  const steps = [...$('#steps').children]; steps[0].classList.add('on');
  await Promise.race([Promise.all(['700 60px Unbounded', '400 30px Onest', '600 30px Onest'].map((f) => document.fonts.load(f, 'Прочитай 365'))), new Promise((r) => setTimeout(r, 1500))]);
  try {
    const F = await film({ canvas: $('#film'), words, acts: [...document.querySelectorAll('.act')], labels: [0, 1, 2, 3].map((i) => $(`#t${i}`)), beads,
      fall: fall.map((f) => ({ sku: f.sku, body: hex(f.colors[0][0]), pic: hex(f.colors[0][1]) })),
      hooks: {
        // the click of the magnet runs through the word: letters nearest the seam jump first and highest
        snap(f) { if (scrollY < innerHeight) [...words[0].querySelectorAll('i')].forEach((l, i, all) => { const d = Math.abs(i - (all.length - 1) / 2); l.animate([{ transform: 'none' }, { transform: `translateY(${-(16 - d * 3.4) * (0.6 + f)}%) rotate(${(i - 3) * 2.2 * f}deg)`, offset: 0.3 }, { transform: 'translateY(2%)', offset: 0.66 }, { transform: 'none' }], { duration: 620, delay: d * 38, easing: 'cubic-bezier(.23,1,.32,1)' }); }); if (touched) navigator.vibrate?.(14); else setTimeout(() => { if (!touched) hint.classList.add('on'); }, 1100); },
        pulled() { touched = true; hint.classList.remove('on'); }, step(i) { steps.forEach((l, k) => l.classList.toggle('on', k === i)); }, picked: say, act(i) { top.classList.toggle('lite', i === 2); },
      } });
    window.__film = F; $('#toss').onclick = () => F.toss(); $('#take').onclick = () => choose(pick.id, true, pick.colors); new ResizeObserver(() => F.remeasure()).observe($('#a4'));
  } catch (e) { console.error(e); document.documentElement.classList.remove('film'); }
}
