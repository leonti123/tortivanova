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
  let count = 0;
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
  if ([...cart.keys()].some(item => !num(item.price))) items.append(site.texts.priceNote);
  if (!count) items.append('Выберите десерт в каталоге или опишите свой заказ ниже.');
  for (const badge of $$('[data-order] b')) badge.textContent = count;
  document.body.classList.toggle('hasOrder', count > 0);
  $('#back').textContent = count ? 'Выбрать ещё' : 'Перейти в каталог';
  const inscription = form.elements.message;
  inscription.disabled = count > 0 && ![...cart.keys()].some(item => catOf(item)?.inscr);
  inscription.parentElement.hidden = inscription.disabled;
  if (inscription.disabled || !count) inscription.value = '';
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
  const fields = form.elements;
  const name = singleLine(fields.name.value);
  const phone = fields.phone.value.trim();
  if (!/\p{L}.*\p{L}/u.test(name)) fields.name.setCustomValidity('Введите имя, минимум две буквы.');
  if (!/^[+\d\s()\-]+$/.test(phone) || !/^\d{10,15}$/.test(phone.replace(/\D/g,''))) fields.phone.setCustomValidity('Введите номер из 10–15 цифр.');
  if (!cart.size && !singleLine(fields.comment.value) && !singleLine(fields.message.value)) {
    fields.comment.setCustomValidity('Опишите, какой десерт вам нужен, или выберите его в каталоге.');
  }
  if (!form.reportValidity()) return;
  const details = ['Сайт tortivanova38.ru'];
  for (const [item,quantity] of cart) details.push(nameOf(item) + ' × ' + quantity + (num(item.price) ? ' (' + formatPrice(quantity*num(item.price)) + ')' : ''));
  if (!cart.size) details.push('Индивидуальный заказ');
  if (fields.date.value) details.push('Дата ' + fields.date.value.split('-').reverse().join('.'));
  if (fields.guests.value) details.push('Гостей ' + fields.guests.value);
  if (!fields.message.disabled && singleLine(fields.message.value)) details.push('Надпись «' + singleLine(fields.message.value) + '»');
  const payload = {site:location.hostname,name,phone,details:details.join(', '),comment:singleLine(fields.comment.value),website:fields.website.value};
  setSending(true);
  statusText.textContent = 'Отправляем заявку…';
  let success = false;
  try {
    const response = await fetch(LEAD_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(payload),signal:AbortSignal.timeout(30000)});
    if (!response.ok || !(await response.json()).ok) throw Error('delivery');
    cart.clear();
    form.reset();
    success = true;
    if (window.goal) goal('lead');
  } catch {
    statusText.textContent = 'Не удалось подтвердить отправку. Попробуйте ещё раз или напишите в группу Анны.';
  } finally {
    setSending(false);
    renderOrder();
    if (success) {
      order.classList.add('received');
      statusText.textContent = 'Спасибо, заявка принята!';
    }
    statusText.scrollIntoView({block:'nearest'});
  }
};

function renderSite() {
  renderTexts(); renderContacts(); renderPhotos();
  renderHero(); renderFilters(); renderCards(); renderInside(); renderLists(); renderOrder();
}
renderSite();
