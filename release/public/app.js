const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const state = { yachts: [], experiences: [], addons: [], packages: [], bookings: [], editing: null, type: null };
const statuses = [
  ['inquiry','Inquiry'],['quote_sent','Quote sent'],['awaiting_deposit','Awaiting deposit'],
  ['deposit_paid','Deposit paid'],['confirmed','Confirmed'],['waivers_pending','Waivers pending'],
  ['ready_to_sail','Ready to sail'],['completed','Completed'],['cancelled','Cancelled'],
  ['refunded','Refunded'],['rescheduled','Rescheduled'],['no_show','No show']
];
const api = async (url, options = {}) => {
  const response = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Request failed.');
  return data;
};
const esc = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;' }[char]));
const money = value => value == null ? 'Quote' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
const cap = value => value ? String(value).replaceAll('_',' ').replace(/^./, c => c.toUpperCase()) : '';
const dateTime = value => new Intl.DateTimeFormat('en-US', { dateStyle:'medium', timeStyle:'short' }).format(new Date(value));

function renderFleetStats(yachts) {
  const stats = {
    total: yachts.length,
    available: yachts.filter(yacht => yacht.operational_status === 'available').length,
    onCharter: yachts.filter(yacht => yacht.operational_status === 'on_charter').length,
    maintenance: yachts.filter(yacht => yacht.operational_status === 'maintenance').length,
    capacity: yachts.reduce((sum, yacht) => sum + Number(yacht.capacity || 0), 0)
  };

  const container = $('#fleetStats');
  if (!container) return;

  container.innerHTML = `
    <article class="statCard"><strong>${stats.total}</strong><span>Total yachts</span></article>
    <article class="statCard"><strong>${stats.available}</strong><span>Available</span></article>
    <article class="statCard"><strong>${stats.onCharter}</strong><span>On charter</span></article>
    <article class="statCard"><strong>${stats.maintenance}</strong><span>Maintenance</span></article>
    <article class="statCard"><strong>${stats.capacity}</strong><span>Guest capacity</span></article>
  `;
}


async function boot() {
  const session = await api('/api/session');
  showAuth(session.loggedIn);
  if (session.loggedIn) await loadAll();
}
function showAuth(loggedIn) {
  $('#login').classList.toggle('hidden', loggedIn);
  $('#app').classList.toggle('hidden', !loggedIn);
  $('#logout').classList.toggle('hidden', !loggedIn);
}
$('#loginForm').onsubmit = async event => {
  event.preventDefault();
  $('#loginError').textContent = '';
  try {
    await api('/api/login', { method:'POST', body:JSON.stringify(Object.fromEntries(new FormData(event.target))) });
    showAuth(true);
    await loadAll();
  } catch (error) { $('#loginError').textContent = error.message; }
};
$('#logout').onclick = async () => { await api('/api/logout', { method:'POST' }); showAuth(false); };
$$('.nav').forEach(button => button.onclick = () => {
  $$('.nav').forEach(item => item.classList.toggle('active', item === button));
  $$('.view').forEach(view => view.classList.toggle('hidden', view.id !== button.dataset.view));
});

async function loadAll() {
  await Promise.all([loadDashboard(), loadYachts(), loadExperiences(), loadAddons(), loadPackages(), loadBookings()]);
}
async function loadDashboard() {
  const data = await api('/api/dashboard');
  $('#metrics').innerHTML = [
    ['Active yachts',data.yachts.active],['Experiences',data.experiences.active],
    ['Packages',data.packages.active],['Bookings',data.bookings.total],['Departures today',data.bookings.today]
  ].map(item => `<article class="metric"><span>${item[1]}</span><p>${item[0]}</p></article>`).join('');
  $('#rezdyState').innerHTML = data.rezdyConfigured ? '<b class="good">API key configured</b>' : '<b class="warn">API key not configured</b>';
}
async function loadYachts() {
  state.yachts = await api('/api/yachts');
  renderFleetStats(state.yachts);
  $('#yachtGrid').innerHTML = state.yachts.map(yacht => {
    const status = yacht.operational_status || 'available';
    const statusLabel = {
      available: 'AVAILABLE',
      on_charter: 'ON CHARTER',
      cleaning: 'CLEANING',
      maintenance: 'MAINTENANCE',
      out_of_service: 'OUT OF SERVICE'
    }[status] || status.replaceAll('_', ' ').toUpperCase();

    return `<article class="card" data-yacht="${yacht.id}">
      <div class="row">
        <h2>${esc(yacht.name)}</h2>
        <span class="pill ${yacht.active?'':'off'}">${yacht.active?'ACTIVE':'INACTIVE'}</span>
      </div>
      <div class="statusRow">
        <span class="pill operational ${esc(status)}">${esc(statusLabel)}</span>
      </div>
      <div class="capacityNum">${yacht.capacity}</div>
      <p>maximum guests</p>
      <p class="small">${(yacht.amenities||[]).slice(0,3).map(esc).join(' · ')||'No amenities listed'}</p>
      <p class="small">Rezdy: ${esc(yacht.rezdy_product_id||'Not mapped')}</p>
    </article>`;
  }).join('');
  $$('[data-yacht]').forEach(card => card.onclick = () => openEditor('yacht', state.yachts.find(item => item.id == card.dataset.yacht)));
}
async function loadExperiences() {
  state.experiences = await api('/api/experiences');
  $('#experienceTable').innerHTML = table(['Experience','Category','Duration','Status'], state.experiences.map(x => [esc(x.name),cap(x.category),x.duration_hours?`${x.duration_hours} hours`:'Configurable',x.active?'Active':'Inactive']), state.experiences, 'experience');
}
async function loadAddons() {
  state.addons = await api('/api/add-ons');
  $('#addonTable').innerHTML = table(['Add-on','Category','Price','Restrictions'], state.addons.map(x => [esc(x.name),esc(x.category),money(x.price),(x.yacht_restrictions||[]).length?esc(x.yacht_restrictions.join(', ')):'All yachts']), state.addons, 'addon');
}
async function loadPackages() {
  state.packages = await api('/api/packages');
  $('#packageTable').innerHTML = table(['Package','Experience','Base price','Included guests','Deposit','Status'], state.packages.map(x => [esc(x.name),esc(x.experience_name),money(x.base_price),x.included_guests,depositLabel(x),x.active?'Active':'Inactive']), state.packages, 'package');
}
async function loadBookings() {
  state.bookings = await api('/api/bookings');
  $('#bookingTable').innerHTML = state.bookings.length ? `<table><thead><tr><th>Confirmation</th><th>Customer</th><th>Departure</th><th>Yacht</th><th>Guests</th><th>Total</th><th>Status</th></tr></thead><tbody>${state.bookings.map(b => `<tr><td><b>${esc(b.confirmation_code)}</b></td><td>${esc(b.customer_name)}<br><span class="small">${esc(b.customer_email)}</span></td><td>${dateTime(b.departure_at)}</td><td>${esc(b.yacht_name)}</td><td>${b.guest_count}</td><td>${money(b.subtotal)}</td><td><select class="statusSelect" data-booking-status="${b.id}">${statuses.map(s => `<option value="${s[0]}" ${b.status===s[0]?'selected':''}>${s[1]}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>` : '<div class="empty"><h2>No bookings yet</h2><p>Create the first inquiry or reservation.</p></div>';
}
function depositLabel(pkg) {
  if (pkg.deposit_type === 'full') return 'Full payment';
  return pkg.deposit_type === 'fixed' ? money(pkg.deposit_value) : `${Number(pkg.deposit_value)}%`;
}
function table(head, rows, items, type) {
  return `<table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((row,i) => `<tr data-${type}="${items[i].id}">${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

$('#experienceTable').onclick = event => { const row = event.target.closest('[data-experience]'); if (row) openEditor('experience', state.experiences.find(x => x.id == row.dataset.experience)); };
$('#addonTable').onclick = event => { const row = event.target.closest('[data-addon]'); if (row) openEditor('addon', state.addons.find(x => x.id == row.dataset.addon)); };
$('#packageTable').onclick = event => { const row = event.target.closest('[data-package]'); if (row) openEditor('package', state.packages.find(x => x.id == row.dataset.package)); };
$('#bookingTable').onchange = async event => {
  const select = event.target.closest('[data-booking-status]');
  if (!select) return;
  try { await api(`/api/bookings/${select.dataset.bookingStatus}/status`, { method:'PUT', body:JSON.stringify({status:select.value}) }); await Promise.all([loadBookings(),loadDashboard()]); }
  catch (error) { alert(error.message); }
};
$('#newYacht').onclick = () => openEditor('yacht');
$('#newExperience').onclick = () => openEditor('experience');
$('#newAddon').onclick = () => openEditor('addon');
$('#newPackage').onclick = () => openEditor('package');
$('#newBooking').onclick = () => openEditor('booking');
function openEditor(type, item = null) {
  state.type = type;
  state.editing = item;
  $('#formError').textContent = '';
  $('#editorEyebrow').textContent = type.toUpperCase();
  $('#editorTitle').textContent = `${item?'Edit':'Add'} ${type}`;
  $('#editorFields').innerHTML = fields(type, item || {});
  $('#editor').showModal();
}
function fields(type, x) {
  if (type === 'yacht') return `${input('name','Yacht name',x.name,true)}${input('capacity','Maximum guests',x.capacity,true,'number')}${input('home_marina','Home marina',x.home_marina)}${input('rezdy_product_id','Rezdy product code',x.rezdy_product_id)}${input('rezdy_booking_url','Rezdy booking URL',x.rezdy_booking_url)}${input('amenities','Amenities, comma separated',(x.amenities||[]).join(', '),false,'text','wide')}${input('description','Description',x.description,false,'textarea','wide')}${select('operational_status','Operational status',x.operational_status||'available',[['available','Available'],['on_charter','On charter'],['cleaning','Cleaning'],['maintenance','Maintenance'],['out_of_service','Out of service']])}${select('active','Status',x.active??true,[['true','Active'],['false','Inactive']])}`;
  if (type === 'addon') return `${input('category','Category',x.category,true)}${input('name','Add-on name',x.name,true)}${select('pricing_type','Pricing type',x.pricing_type||'quote',[['flat','Flat'],['per_person','Per person'],['per_hour','Per hour'],['quote','Quote']])}${input('price','Price',x.price,false,'number')}${input('yacht_restrictions','Yacht restrictions, comma separated',(x.yacht_restrictions||[]).join(', '),false,'text','wide')}${select('active','Status',x.active??true,[['true','Active'],['false','Inactive']])}`;
  if (type === 'package') return `${select('experience_id','Experience',x.experience_id||'',state.experiences.map(e=>[String(e.id),e.name]),true)}${input('name','Package name',x.name,true)}${input('base_price','Base price',x.base_price??0,true,'number')}${input('included_guests','Included guests',x.included_guests??1,true,'number')}${input('additional_guest_price','Additional guest price',x.additional_guest_price??0,true,'number')}${select('deposit_type','Deposit type',x.deposit_type||'percentage',[['percentage','Percentage'],['fixed','Fixed amount'],['full','Full payment']])}${input('deposit_value','Deposit value',x.deposit_value??25,true,'number')}${select('active','Status',x.active??true,[['true','Active'],['false','Inactive']])}${input('description','Description',x.description,false,'textarea','wide')}`;
  const activeExperiences = state.experiences.filter(e=>e.active);
  const activeYachts = state.yachts.filter(y=>y.active);
  return `${input('customer_name','Customer name','',true)}${input('customer_email','Customer email','',true,'email')}${input('customer_phone','Customer phone')}${input('guest_count','Guest count',1,true,'number')}${select('experience_id','Experience','',activeExperiences.map(e=>[String(e.id),e.name]),true)}${select('package_id','Package (optional)','',[['','No package'],...state.packages.filter(p=>p.active).map(p=>[String(p.id),`${p.experience_name} — ${p.name}`])])}${select('yacht_id','Yacht','',activeYachts.map(y=>[String(y.id),`${y.name} (${y.capacity})`]),true)}${input('departure_at','Departure date and time','',true,'datetime-local')}${select('status','Status','inquiry',statuses)}${input('rezdy_order_number','Rezdy order number')}${input('notes','Notes','',false,'textarea','wide')}`;
}
function input(name,label,value='',required=false,type='text',className='') {
  return `<label class="${className}">${label}${type==='textarea'?`<textarea name="${name}">${esc(value)}</textarea>`:`<input name="${name}" type="${type}" value="${esc(value??'')}" ${required?'required':''} ${type==='number'?'step="0.01" min="0"':''}>`}</label>`;
}
function select(name,label,value,options,required=false) {
  return `<label>${label}<select name="${name}" ${required?'required':''}>${options.map(option => `<option value="${esc(option[0])}" ${String(value)===String(option[0])?'selected':''}>${esc(option[1])}</option>`).join('')}</select></label>`;
}
$('#closeEditor').onclick = $('#cancelEditor').onclick = () => $('#editor').close();
$('#editorForm').onsubmit = async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target));
  data.active = data.active === 'true';
  if (state.type === 'yacht') data.amenities = (data.amenities||'').split(',').map(s=>s.trim()).filter(Boolean);
  if (state.type === 'addon') { data.yacht_restrictions = (data.yacht_restrictions||'').split(',').map(s=>s.trim()).filter(Boolean); data.all_charters = true; }
  try {
    const base = state.type === 'yacht' ? '/api/yachts' : state.type === 'experience' ? '/api/experiences' : state.type === 'addon' ? '/api/add-ons' : state.type === 'package' ? '/api/packages' : '/api/bookings';
    await api(state.editing ? `${base}/${state.editing.id}` : base, { method:state.editing?'PUT':'POST', body:JSON.stringify(data) });
    $('#editor').close();
    await loadAll();
  } catch (error) { $('#formError').textContent = error.message; }
};
$('#findYachts').onclick = async () => {
  const guests = Number($('#guestCount').value);
  try {
    const yachts = await api(`/api/yachts/eligible/${guests}`);
    $('#capacityResults').innerHTML = yachts.length ? yachts.map(y => `<article class="card"><h2>${esc(y.name)}</h2><div class="capacityNum">${y.capacity}</div><p>maximum guests</p></article>`).join('') : '<p>No active yacht can accommodate this group.</p>';
  } catch (error) { $('#capacityResults').innerHTML = `<p class="error">${esc(error.message)}</p>`; }
};
boot();
