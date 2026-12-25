'use strict'
// Все данные сайта лежат в data.js. Режим мастера меняет site и вызывает renderSite().
const LEAD_URL = 'https://script.google.com/macros/s/AKfycbzN-_eIxAnT0NVpldXKNsfnBlh7oI1QBnIiXasaO7uNjmNkCj4f-V1-0b9DfNPoqSh_sQ/exec';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const original = window.SITE_DATA;
let site = structuredClone(original);
let photoURL = p => p;
let editor = null;

const byId = id => site.items.find(item => item.id === id);
const num = s => Number(String(s ?? '').replace(/[^\d]/g,'')) || 0;
const formatPrice = amount => amount.toLocaleString('ru-RU') + ' ₽';
const catOf = item => site.cats.find(c => c.id === item.cat);
const nameOf = item => item.cat === 'donut' ? 'Донат-кейк «' + item.name + '»' : item.name;
const order = $('#order');
const product = $('#product');
const form = $('form');
const statusText = $('#status');
const submit = $('.submit');
const cart = new Map();
const today = new Date().toLocaleDateString('sv-SE', {timeZone:'Asia/Irkutsk'});
form.elements.date.min = today;
const nav = $('nav');
const menu = $('.menu');

function toggleMenu(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
}
menu.onclick = () => toggleMenu(!nav.classList.contains('open'));
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) toggleMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') toggleMenu(false);
});
for (const modal of [order,product]) {
  modal.querySelector('.close').onclick = () => modal.close();
  modal.onclick = event => {
    if (event.target !== modal || submit.disabled) return;
    const rect = modal.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) modal.close();
  };
}

/* тексты, контакты, фото */
function renderTexts() {
  const t = site.texts;
  document.title = t.title;
  $('meta[name=description]').content = t.desc;
  for (const node of $$('[data-t]')) {
    const k = node.dataset.t;
    if (k in t && node !== document.activeElement) node.textContent = t[k];
  }
}
function telHref(phone) {
  let d = String(phone || '').replace(/\D/g,'');
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  if (d.length === 10) d = '7' + d;
  return 'tel:+' + d;
}
function renderContacts() {
  const c = site.contacts;
  for (const a of $$('a[href^="tel:"]')) a.href = telHref(c.phone);
  for (const node of $$('[data-c]')) if (node !== document.activeElement) node.textContent = c[node.dataset.c] || '';
  $('footer .tel').hidden = !c.phone && !editor;
  for (const a of $$('[data-l]')) {
    const v = c[a.dataset.l] || '';
    a.hidden = !v;
    if (v) a.href = v;
  }
}
function renderPhotos() {
  for (const img of $$('[data-p]')) img.src = photoURL(site.photos[img.dataset.p]);
}

function openProduct(item) {
  if (editor) return editor.edit('items', item.id);
  const img = product.querySelector('img');
  img.src = photoURL(item.img);
  img.alt = nameOf(item);
  $('#productName').textContent = nameOf(item);
  const weight = item.weight ? ' ' + site.texts.weightNote + ' — ' + item.weight + '.' : '';
  const price = num(item.price) ? ' Цена — ' + formatPrice(num(item.price)) + '.' : '';
  product.querySelector('p').textContent = item.desc + weight + price;
  $('#add').onclick = () => {
    product.close();
    changeQuantity(item, 1);
    showOrder();
  };
  product.showModal();
  product.scrollTop = 0;
}

/* большое фото на главном экране */
let slides = [], slide = 0;
function renderHero() {
  slides = site.items.filter(item => item.hero);
  if (!slides.length) slides = site.items.slice(0,4);
  slide = Math.min(slide, Math.max(0, slides.length - 1));
  showSlide(0);
}
function showSlide(direction) {
  if (!slides.length) return;
  slide = (slide + direction + slides.length) % slides.length;
  const item = slides[slide];
  $('#feature').src = photoURL(item.img);
  $('#feature').alt = item.name;
  $('.heroPhoto').setAttribute('aria-label','Открыть ' + item.name);
  $('#title').textContent = item.name + (item.weight ? ' · ' + item.weight : '');
  for (const b of $$('.caption .prev,.caption .next')) b.hidden = slides.length < 2;
}
$('.next').onclick = () => showSlide(1);
$('.prev').onclick = () => showSlide(-1);
$('.heroPhoto').onclick = $('#title').onclick = () => slides[slide] && openProduct(slides[slide]);

function optionButton(container, label, action, pressed) {
  const button = document.createElement('button');
  button.textContent = label;
  button.setAttribute('aria-pressed',String(!!pressed));
  button.onclick = () => {
    for (const other of container.children) other.setAttribute('aria-pressed',String(other === button));
    action();
  };
  container.append(button);
  return button;
}

/* каталог */
const cards = $('.cards');
const more = $('#more');
let filter = 'all', shown = 8;
function list() {
  return filter === 'all' ? site.items : site.items.filter(item => item.cat === filter);
}
function renderFilters() {
  const used = new Set(site.items.map(item => item.cat));
  if (filter !== 'all' && !site.cats.some(c => c.id === filter)) filter = 'all';
  const box = $('.filters');
  box.replaceChildren();
  for (const c of [{id:'all',name:site.texts.allCat}, ...site.cats.filter(c => editor || used.has(c.id))]) {
    optionButton(box, c.name, () => { filter = c.id; shown = 8; renderCards(); }, c.id === filter);
  }
}
function renderCards() {
  const items = list();
  cards.replaceChildren();
  for (const item of items.slice(0,shown)) {
    const card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = '<button class="preview"><img loading="lazy" alt=""><span></span></button><div class="cardLine"><span></span><button class="addSmall">+</button></div>';
    card.querySelector('img').src = photoURL(item.img);
    card.querySelector('.preview span').textContent = item.name;
    card.querySelector('.preview').onclick = () => openProduct(item);
    card.querySelector('.cardLine span').textContent = num(item.price) ? formatPrice(num(item.price)) : (catOf(item)?.name || '');
    const add = card.querySelector('.addSmall');
    add.setAttribute('aria-label','Добавить в заказ ' + nameOf(item));
    add.onclick = () => {
      changeQuantity(item,1);
      showOrder();
    };
    cards.append(card);
  }
  if (!items.length && editor) cards.innerHTML = '<p class="master-empty">В этой категории пока нет десертов</p>';
  more.hidden = shown >= items.length;
}
more.onclick = () => { shown += 8; renderCards(); };

/* что внутри: десерты с фото в разрезе */
let flavor = null;
function renderInside() {
  const sliced = site.items.filter(item => item.slice);
  $('#inside').hidden = !sliced.length;
  const box = $('#flavors');
  box.replaceChildren();
  if (!sliced.length) return;
  if (!sliced.some(item => item.id === flavor)) flavor = sliced[0].id;
  for (const item of sliced) {
    const b = optionButton(box, item.name, () => { flavor = item.id; showFlavor(item); }, item.id === flavor);
    if (item.id === flavor) showFlavor(item);
  }
}
function showFlavor(item) {
  const img = $('#slice');
  img.src = photoURL(item.slice);
  img.style.objectPosition = item.pos || '';
  img.alt = nameOf(item) + ' в разрезе';
  $('#taste').textContent = item.desc;
  $('#choose').textContent = 'Выбрать «' + item.name + '»';
  $('#choose').onclick = () => openProduct(item);
}
$('#slice').onclick = () => { if (editor && flavor) editor.edit('items', flavor); };

/* отзывы и вопросы */
function renderLists() {
  const quotes = $('.quotes');
  quotes.replaceChildren();
  for (const r of site.reviews) {
    const q = document.createElement('blockquote');
    q.dataset.edit = 'reviews:' + r.id;
    q.textContent = '«' + r.text + '»';
    const cite = document.createElement('cite');
    cite.textContent = [r.name, r.sub].filter(Boolean).join(' · ');
    q.append(cite);
    quotes.append(q);
  }
  const faq = $('#faqList');
  faq.replaceChildren();
  for (const f of site.faq) {
    const d = document.createElement('details');
    d.dataset.edit = 'faq:' + f.id;
    d.innerHTML = '<summary></summary><p></p>';
    d.querySelector('summary').textContent = f.q;
    d.querySelector('p').textContent = f.a;
    faq.append(d);
  }
}
document.addEventListener('click', e => {
  if (!editor) return;
  const ed = e.target.closest('[data-edit]');
  if (!ed) return;
  e.preventDefault();
  const [k, id] = ed.dataset.edit.split(':');
  editor.edit(k, id);
});

/* Расчёт на странице и отдельный снимок, который посетитель добавил в заказ. */
let orderEstimate = null;
const adults = $('#adults'), kids = $('#kids');
function cakeFormat(kg) {
  if (!kg) return {type:'Добавьте хотя бы одного гостя'};
  if (kg <= 0.5) return {type:'Бенто', diameter:'10'};
  if (kg <= 4.5) {
    const diameter = Math.round(Math.sqrt(kg) * 6.25) * 2;
    return {type:'Один ярус', diameter:kg === 2 ? '16–18' : diameter};
  }
  if (kg <= 8) return {type:'Высокий торт или два яруса'};
  if (kg <= 14) return {type:'Два яруса'};
  return {type:'Можно разделить на несколько тортов'};
}
function estimateCake() {
  const a = Number(adults.value), k = Number(kids.value);
  const sweets = $('#sweets').checked, wedding = $('#wedding').checked, summer = $('#summer').checked;
  const adultPortion = sweets ? 150 : 200, childPortion = sweets ? 90 : 130;
  const grams = Math.round((a * adultPortion + k * childPortion) * (wedding ? 1.15 : 1) * (summer ? 0.9 : 1));
  const kg = Math.ceil(grams / 500) / 2;
  const weight = kg.toLocaleString('ru-RU') + ' кг';
  const {type, diameter} = cakeFormat(kg);
  const size = diameter ? type + ', ' + (kg === 2 ? '' : 'около ') + diameter + ' см в диаметре' : type;
  const options = [sweets && 'другие десерты', wedding && 'свадьба, запас на разрез', summer && 'летом'].filter(Boolean);
  const summary = [
    'Торт ≈ ' + weight + ' · ' + size,
    'Гостей — ' + (a+k) + ' (взрослых — ' + a + ', детей — ' + k + ')',
    options.join(' · ')
  ].filter(Boolean).join('\n');
  return {a, k, grams, kg, weight, type, diameter, summary, adultPortion, childPortion};
}

function drawTable({a,k,kg}) {
  const cake = $('.partyCake');
  cake.hidden = !kg;
  cake.style.width = Math.min(54, 27 + Math.sqrt(kg)*9) + '%';
  const plates = $('#plates');
  // Для больших компаний показываем группы мест, чтобы тарелки не сливались.
  const n = Math.min(a+k, 36);
  const large = Math.round(n * a / (a+k || 1));
  while (plates.childElementCount > n) plates.lastElementChild.remove();
  for (let i=0; i<n; i++) {
    const angle = 2 * Math.PI * i / n;
    const plate = plates.children[i] || document.createElement('i');
    plate.classList.toggle('childPlate', i >= large);
    plate.style.left = 50 + 39 * Math.sin(angle) + '%';
    plate.style.top = 50 - 39 * Math.cos(angle) + '%';
    plate.style.width = Math.min(14, 215/n) * (i < large ? 1 : .75) + '%';
    if (!plate.parentNode) plates.append(plate);
  }
}
function updateCalc() {
  const result = estimateCake();
  const {a,k,kg,weight,grams,type,diameter,adultPortion,childPortion} = result;
  for (const field of [adults,kids]) {
    field.previousElementSibling.disabled = !Number(field.value);
    field.nextElementSibling.disabled = a+k >= 999;
  }
  $('#adultPortion').textContent = 'по ' + adultPortion + ' г';
  $('#childPortion').textContent = 'по ' + childPortion + ' г';
  const guests = a + k;
  const ending = guests % 10 === 1 && guests % 100 !== 11 ? 'гостя' : 'гостей';
  $('#partyCount').textContent = guests ? 'На ' + guests + ' ' + ending : 'Сколько гостей?';
  $('.weightLine').hidden = !kg;
  $('.weightLine').classList.toggle('longWeight', weight.length > 6);
  $('.weightLine').classList.toggle('wideWeight', weight.length > 7);
  $('#cakeWeight span').textContent = weight;
  $('.weightLine').classList.toggle('shortWeight', weight.length === 4);
  $('#cakeSize').textContent = type;
  if (diameter) {
    const line = document.createElement('span');
    line.textContent = 'Диаметр ' + (kg === 2 ? '' : '≈ ') + diameter + ' см';
    $('#cakeSize').append(line);
  }
  const reserve = kg * 1000 - grams;
  $('#cakeNote').textContent = kg ? 'На порции ' + grams.toLocaleString('ru-RU') + '\u00a0г' + (reserve ? ' + ' + reserve + '\u00a0г в запасе' : '') : '';
  $('#orderCake').disabled = !kg;
  $('#orderCake').textContent = kg ? (orderEstimate ? 'Обновить расчёт · ' : 'Заказать торт на ') + weight : 'Заказать торт';
  drawTable(result);
}
for (const field of [adults,kids]) {
  const other = field === adults ? kids : adults;
  const setCount = n => {
    field.value = Math.max(0, Math.min(999 - Number(other.value), Math.floor(n)));
    updateCalc();
  };
  field.previousElementSibling.onclick = () => setCount(Number(field.value) - 1);
  field.nextElementSibling.onclick = () => setCount(Number(field.value) + 1);
  field.oninput = () => field.value === '' ? updateCalc() : setCount(Number(field.value));
  field.onblur = () => setCount(Number(field.value));
}
for (const field of $$('.factors input')) field.onchange = updateCalc;
$('#orderCake').onclick = () => {
  if (editor || submit.disabled) return;
  orderEstimate = estimateCake();
  updateCalc();
  form.elements.comment.setCustomValidity('');
  renderOrder();
  showOrder();
};
$('#editCalc').onclick = () => {
  const guests = form.elements.guests;
  if (!orderEstimate && guests.value && guests.validity.valid) {
    adults.value = guests.value;
    kids.value = 0;
    updateCalc();
  }
  order.close();
  $('#calc').scrollIntoView();
  $('#calcTitle').focus({preventScroll:true});
};
$('#removeCalc').onclick = () => {
  orderEstimate = null;
  updateCalc();
  renderOrder();
};
updateCalc();

/* заказ */
function changeQuantity(item, delta) {
  const quantity = (cart.get(item) || 0) + delta;
  if (quantity > 0) cart.set(item,quantity);
  else cart.delete(item);
  statusText.textContent = '';
  form.elements.comment.setCustomValidity('');
  renderOrder();
}
function renderOrder() {
  for (const item of [...cart.keys()]) if (!site.items.includes(item)) cart.delete(item);
  const items = $('#items');
  items.replaceChildren();
  let total = 0;
  const hasCake = [...cart.keys()].some(item => item.cat === 'tort' || item.cat === 'bento');
  let count = orderEstimate && !hasCake ? 1 : 0;
  $('#calcSummary').textContent = orderEstimate?.summary || '';
  $('#calcSummary').hidden = $('#removeCalc').hidden = !orderEstimate;
  $('#editCalc').textContent = orderEstimate ? 'Изменить расчёт' : 'Рассчитать вес торта';
  form.elements.guests.parentElement.hidden = !!orderEstimate;
  for (const [item,quantity] of cart) {
    const price = num(item.price);
    count += quantity;
    const row = document.createElement('div');
    row.className = 'item';
    row.innerHTML = '<img alt=""><span></span><div class="counter"><button>−</button><output></output><button>+</button></div>';
    row.querySelector('img').src = photoURL(item.img);
    row.querySelector('span').textContent = nameOf(item) + (price ? ' · ' + formatPrice(price*quantity) : '');
    total += price * quantity;
    row.querySelector('output').textContent = quantity;
    const [minus,plus] = row.querySelectorAll('button');
    minus.setAttribute('aria-label',(quantity === 1 ? 'Удалить ' : 'Уменьшить количество ') + nameOf(item));
    plus.setAttribute('aria-label','Увеличить количество ' + nameOf(item));
    minus.onclick = () => changeQuantity(item,-1);
    plus.onclick = () => changeQuantity(item,1);
    plus.disabled = quantity >= 99;
    items.append(row);
  }
  if (total) {
    const subtotal = document.createElement('strong');
    subtotal.textContent = 'Итого по ценам каталога — ' + formatPrice(total);
    items.append(subtotal);
  }
  if (orderEstimate || [...cart.keys()].some(item => !num(item.price))) items.append(site.texts.priceNote);
  if (!count) items.append('Выберите десерт в каталоге или опишите свой заказ ниже.');
  for (const badge of $$('[data-order] b')) badge.textContent = count;
  document.body.classList.toggle('hasOrder', count > 0);
  $('#back').textContent = count ? 'Выбрать ещё' : 'Перейти в каталог';
  form.elements.guests.disabled = !!orderEstimate;
  const inscription = form.elements.message;
  inscription.disabled = !orderEstimate && count > 0 && ![...cart.keys()].some(item => catOf(item)?.inscr);
  inscription.parentElement.hidden = inscription.disabled;
  if (inscription.disabled) inscription.value = '';
}
function showOrder() {
  if (editor) return;
  if (!submit.disabled) statusText.textContent = '';
  order.classList.remove('received');
  order.showModal();
  order.scrollTop = 0;
}
$('#back').onclick = () => {
  order.close();
  $('#catalog').scrollIntoView();
};
for (const button of $$('[data-order]')) button.onclick = showOrder;

/* Фото-референсы: сжимаем в браузере и отправляем вместе с заявкой */
const MAX_REFS = 3;
const REF_HINT = $('#refHint').textContent;
let refs = [], refsReady = Promise.resolve();
const loadImage = blob => new Promise((resolve,reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(Error('decode'));
  img.src = URL.createObjectURL(blob);
});
let heicReady;
const loadHeic = () => heicReady ||= new Promise((resolve,reject) => {
  if (window.heic2any) return resolve();
  const script = document.createElement('script');
  script.src = 'vendor/heic2any.min.js';
  script.onload = resolve;
  script.onerror = () => { heicReady = null; reject(Error('heic')); };
  document.head.append(script);
});
async function refToJpeg(file) {
  let img;
  try { img = await loadImage(file); }
  catch (error) {
    // Фото с iPhone (HEIC) открывает только Safari, остальным переводим в JPG
    const head = String.fromCharCode(...new Uint8Array(await file.slice(4,12).arrayBuffer()));
    if (!/^ftyp(hei|hev|mif1|msf1)/.test(head)) throw error;
    await loadHeic();
    img = await loadImage([].concat(await heic2any({blob:file,toType:'image/jpeg',quality:.9}))[0]);
  }
  const ratio = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  URL.revokeObjectURL(img.src);
  for (const quality of [.85,.7,.5]) {
    const url = canvas.toDataURL('image/jpeg', quality);
    if (url.startsWith('data:image/jpeg') && url.length < 1900000) return url;
  }
  throw Error('size');
}
function renderRefs() {
  $('#refList').replaceChildren(...refs.map((url,i) => {
    const box = document.createElement('div');
    box.innerHTML = '<img alt=""><button type="button">×</button>';
    box.querySelector('img').src = url;
    box.querySelector('img').alt = 'Референс ' + (i+1);
    const remove = box.querySelector('button');
    remove.setAttribute('aria-label','Убрать референс ' + (i+1));
    remove.onclick = () => {
      refs = refs.filter(ref => ref !== url);
      $('#refHint').textContent = REF_HINT;
      renderRefs();
      $('.refAdd').focus();
    };
    return box;
  }));
  $('.refAdd').hidden = refs.length >= MAX_REFS;
  $('.refAdd span').textContent = refs.length ? 'Добавить ещё фото' : 'Добавить референс';
}
async function addRefs(files) {
  const hint = $('#refHint');
  const extra = files.length > MAX_REFS - refs.length;
  let failed = 0;
  hint.textContent = 'Готовим фото…';
  for (const file of files.slice(0, MAX_REFS - refs.length)) {
    try {
      const url = await refToJpeg(file);
      if (!refs.includes(url)) refs.push(url);
    } catch { failed++; }
  }
  renderRefs();
  hint.textContent = failed ? 'Не удалось открыть фото. Попробуйте другое или сделайте его скриншот'
    : extra ? 'Можно приложить до 3 фото, остальные не добавили' : REF_HINT;
}
$('.refAdd').onclick = () => $('#refFile').click();
$('#refFile').onchange = event => {
  const files = [...event.target.files];
  event.target.value = '';
  if (!files.length) return;
  form.elements.comment.setCustomValidity('');
  statusText.textContent = '';
  refsReady = refsReady.then(() => addRefs(files));
};

const singleLine = value => value.trim().replace(/\s+/g,' ');
form.addEventListener('input', event => {
  event.target.setCustomValidity('');
  form.elements.comment.setCustomValidity('');
  statusText.textContent = '';
});
function setSending(sending) {
  for (const control of $$('#order button,form input,form textarea')) control.disabled = sending;
  order.oncancel = event => { if (sending) event.preventDefault() };
}
form.onsubmit = async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  await refsReady;
  submit.disabled = false;
  const fields = form.elements;
  const name = singleLine(fields.name.value);
  const phone = fields.phone.value.trim();
  if (!/\p{L}.*\p{L}/u.test(name)) fields.name.setCustomValidity('Введите имя, минимум две буквы.');
  if (!/^[+\d\s()\-]+$/.test(phone) || !/^\d{10,15}$/.test(phone.replace(/\D/g,''))) fields.phone.setCustomValidity('Введите номер из 10–15 цифр.');
  if (!cart.size && !orderEstimate && !singleLine(fields.comment.value) && !singleLine(fields.message.value) && !refs.length) {
    fields.comment.setCustomValidity('Опишите, какой десерт вам нужен, или выберите его в каталоге.');
  }
  if (!form.reportValidity()) return;
  const details = ['Сайт tortivanova38.ru'];
  if (orderEstimate) details.push(orderEstimate.summary.replaceAll('\n', ', '));
  for (const [item,quantity] of cart) details.push(nameOf(item) + ' × ' + quantity + (num(item.price) ? ' (' + formatPrice(quantity*num(item.price)) + ')' : ''));
  if (!cart.size && !orderEstimate) details.push('Индивидуальный заказ');
  if (fields.date.value) details.push('Дата ' + fields.date.value.split('-').reverse().join('.'));
  if (!orderEstimate && fields.guests.value) details.push('Гостей ' + fields.guests.value);
  if (!fields.message.disabled && singleLine(fields.message.value)) details.push('Надпись «' + singleLine(fields.message.value) + '»');
  const payload = {site:location.hostname,name,phone,details:details.join(', '),comment:singleLine(fields.comment.value),website:fields.website.value};
  if (refs.length) payload.photos = refs.map(url => url.split(',')[1]);
  const refCount = refs.length;
  setSending(true);
  statusText.textContent = refCount ? 'Отправляем заявку и фото…' : 'Отправляем заявку…';
  let success = false, lostRefs = false;
  try {
    const response = await fetch(LEAD_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(payload),signal:AbortSignal.timeout(refCount ? 90000 : 30000)});
    const result = response.ok && await response.json();
    if (!result?.ok) throw Error('delivery');
    lostRefs = refCount > 0 && result.photos !== refCount;
    cart.clear();
    orderEstimate = null;
    updateCalc();
    form.reset();
    refs = [];
    renderRefs();
    success = true;
    if (window.goal) goal('lead');
  } catch {
    statusText.textContent = 'Не удалось подтвердить отправку. Попробуйте ещё раз или напишите в группу Анны.';
  } finally {
    setSending(false);
    renderOrder();
    if (success) {
      order.classList.add('received');
      statusText.textContent = lostRefs ? 'Спасибо, заявка принята! Фото загрузились не все, пришлите их Анне в сообщения группы.' : 'Спасибо, заявка принята!';
    }
    statusText.scrollIntoView({block:'nearest'});
  }
};

function renderSite() {
  renderTexts(); renderContacts(); renderPhotos();
  renderHero(); renderFilters(); renderCards(); renderInside(); renderLists(); renderOrder();
}
renderSite();
