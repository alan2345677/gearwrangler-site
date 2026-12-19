// =====================================================================
// MY EXPEDITION (the Handbook): the area for people accepted onto an expedition.
//
// People sign in with an email and password, then join with a shared trip code.
// Staff (Venture Fellows and guides) use a separate staff code for the same trip,
// which unlocks the gear check.
//
// Two data layers, same functions:
//   LiveTripData  the real thing, backed by Supabase (rules in supabase/setup.sql).
//   DemoTripData  keeps everything in this browser, with made-up people.
// The site uses Live once TRIP_CONFIG below is filled in, and the demo until then.
//
// Loaded before index.html's main script; MyTrip.init() runs from its INIT block.
// Uses index.html's helpers: esc, safeUrl, tripNeeds, meetsNeed, entryLevel,
// entrySpecs, shortfallText, shortNeed, needPhrase, gearLabel, kitState, etc.
// =====================================================================

// From Supabase > Project Settings > API. The anon key is meant to be public:
// the database's rules decide what each signed-in person can see.
const TRIP_CONFIG = {
  supabaseUrl: 'https://aqvbqmyvxdxangtguajq.supabase.co',
  supabaseAnonKey: 'sb_publishable_lwjctElIoJj0rd3wazJoIA_gusFrce6'
};

const DemoTripData = (() => {
  const KEY = 'gearwrangler_tripDemo_v1';

  // Each trip has a participant code and a staff code.
  // In the real version these live in the database, not in this file.
  const TRIPS = [
    { id:'demo-patagonia', expeditionId:'undergrad-vodudahue-cloud-forest-patagonia',
      code:'PATAGONIA', staffCode:'PATAGONIA-STAFF', starts:'2026-12-28',
      fallback:{ name:'Vodudahue Cloud Forest - Patagonia', location:'Pumalin Park, Chile', when:'Dec. 28 2026 - Jan. 5, 2027', endsBy:'2027-01-05' } },
    { id:'demo-atacama', expeditionId:'undergrad-atacama-desert',
      code:'ATACAMA', staffCode:'ATACAMA-STAFF', starts:'2027-03-06',
      fallback:{ name:'Atacama Desert', location:'San Pedro de Atacama, Chile', when:'March 6-13, 2027', endsBy:'2027-03-13' } }
  ];

  const normal = code => String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const clone = value => JSON.parse(JSON.stringify(value));
  const newId = prefix => prefix + '-' + Math.random().toString(36).slice(2, 10);

  // A fingerprint of someone's gear, so a staff check can tell when it has changed.
  // Kinds of gear added later (after the first six) count only once someone adds one, so adding
  // a new kind to the site doesn't mark everyone's earlier staff check as changed.
  function gearSig(gear){
    gear = gear || {};
    const parts = PERSONAL_GEAR.map(cat => {
      const g = gear[cat];
      return g ? [g.id, g.level || '', g.specs ? JSON.stringify(g.specs) : ''].join(':') + (g.typed ? ':' + g.name : '') : '-';
    });
    while(parts.length > 6 && parts[parts.length - 1] === '-') parts.pop();
    const extra = Object.keys(gear).filter(k => /^x-/.test(k)).sort().map(k => k + '=' + ((gear[k] && gear[k].name) || '') + (gear[k] && gear[k].got === false ? ':no' : ''));
    if(extra.length) parts.push(extra.join(','));
    return parts.join('|');
  }

  // Product ids from index.html's lists, turned into saved-gear entries.
  function gearOf(ids){
    const gear = {};
    Object.keys(ids).forEach(cat => {
      const product = allProducts(CATEGORIES[cat]).find(p => p.id === ids[cat]);
      if(product) gear[cat] = kitEntryFor(cat, product);
    });
    return gear;
  }

  // ---------- Made-up people for the demo ----------
  function seed(){
    const P = 'demo-patagonia', A = 'demo-atacama';
    const fullKit = { bag:'nemo-disco-15', pad:'thermarest-neoair-xlite-nxt', pack:'osprey-atmos-ag65',
      jacket:'arcteryx-beta-sl', shoes:'salomon-quest5-gtx', headlamp:'blackdiamond-spot400r' };
    const leoBefore = gearOf(Object.assign({}, fullKit, { pack:'gregory-baltoro-75', bag:'seatosummit-spark-15' }));
    const leoNow = gearOf(Object.assign({}, fullKit, { pack:'gregory-baltoro-75', bag:'kelty-cosmic-20' }));
    const maya = gearOf(fullKit);
    const ben = gearOf({ bag:'kelty-cosmic-20', pad:'thermarest-zlite-sol', pack:'osprey-exos-58', jacket:'froggtoggs-ultralite2', shoes:'salomon-quest5-gtx', headlamp:'petzl-actik-core' });

    const staff = (id, name, role, about, joinedAt) => ({ id, name, role, about, bookingUrl:'demo', joinedAt });
    const person = (id, name, about, joinedAt, extra) => Object.assign({ id, name, role:'participant', about, joinedAt, gear:{} }, extra || {});

    const members = {};
    members[P] = [
      staff('m-sam', 'Sam Okafor', 'vf', "WG'27 · led Patagonia last year", '2026-10-20T15:00:00Z'),
      staff('m-priya', 'Priya Natarajan', 'vf', "WG'27 · former NPS ranger", '2026-10-20T16:00:00Z'),
      staff('m-jordan', 'Jordan Reyes', 'guide', 'Lead guide · 12 seasons in Patagonia', '2026-10-21T12:00:00Z'),
      person('m-maya', 'Maya R.', "C'28 · first big trek", '2026-10-22T14:00:00Z', {
        gear:maya, gearUpdatedAt:'2026-10-25T20:00:00Z',
        review:{ status:'verified', note:'Looks great. See you in Chile!', byId:'m-sam', byName:'Sam Okafor', at:'2026-10-27T15:30:00Z', gearSig:gearSig(maya) },
        oneOnOne:{ withId:'m-sam', withName:'Sam Okafor', when:'2026-11-12T16:00' } }),
      person('m-ben', 'Ben Carter', "W'27 · from Denver", '2026-10-22T18:00:00Z', {
        gear:ben, gearUpdatedAt:'2026-10-26T02:00:00Z',
        review:{ status:'changes', note:"Your bag's rated 31°F and nights can hit the 30s. Let's find something warmer, plus a thicker pad.", byId:'m-priya', byName:'Priya Natarajan', at:'2026-10-28T17:00:00Z', gearSig:gearSig(ben) } }),
      person('m-aisha', 'Aisha', 'Nursing ’27 · loves rafting', '2026-10-23T13:00:00Z', {
        gear:gearOf({ pack:'osprey-exos-58', jacket:'patagonia-torrentshell-3l', headlamp:'nitecore-nu25' }), gearUpdatedAt:'2026-11-01T19:00:00Z' }),
      person('m-leo', 'Leo T.', "E'28 · climbing club", '2026-10-23T21:00:00Z', {
        gear:leoNow, gearUpdatedAt:'2026-11-03T22:00:00Z',
        review:{ status:'verified', note:'', byId:'m-priya', byName:'Priya Natarajan', at:'2026-10-30T18:00:00Z', gearSig:gearSig(leoBefore) },
        oneOnOne:{ withId:'m-priya', withName:'Priya Natarajan', when:'2026-11-14T11:30' } }),
      person('m-hannah', 'Hannah Kim', "W'28 · Philly native", '2026-10-24T16:00:00Z', {
        gear:gearOf({ bag:'westernmountaineering-megalite', pad:'nemo-tensor-all-season', pack:'granitegear-crown3-60', jacket:'outdoorresearch-helium', shoes:'lowa-renegade-evo', headlamp:'petzl-actik-core' }),
        gearUpdatedAt:'2026-11-04T15:00:00Z',
        oneOnOne:{ withId:'m-sam', withName:'Sam Okafor', when:'2026-11-18T15:00' } }),
      person('m-diego', 'Diego M.', '', '2026-11-02T20:00:00Z')
    ];
    members[A] = [
      staff('m-tess', 'Tess Alvarez', 'vf', "C'27 · Atacama alum", '2026-10-25T15:00:00Z'),
      staff('m-omar', 'Omar Haddad', 'guide', 'Guide · desert and high altitude', '2026-10-25T16:00:00Z'),
      person('m-june', 'June P.', "C'29", '2026-10-28T14:00:00Z'),
      person('m-raf', 'Rafael', "W'28 · first trip abroad", '2026-10-29T14:00:00Z'),
      person('m-sofia', 'Sofia L.', "E'27", '2026-10-30T14:00:00Z')
    ];

    // Flights. Shared ones show to the crew; Ben's are private, so only staff see them.
    const fly = (who, shared, arrive, depart) => { const m = members[P].find(x => x.id === who); m.travel = { arrive, depart }; m.travelShared = shared; };
    fly('m-sam', true, { flight:'LATAM 287', airport:'PMC', date:'2026-12-27', time:'14:10' }, { flight:'LATAM 290', airport:'PMC', date:'2027-01-05', time:'17:45' });
    fly('m-maya', true, { flight:'LATAM 287', airport:'PMC', date:'2026-12-27', time:'14:10' }, { flight:'LATAM 290', airport:'PMC', date:'2027-01-05', time:'17:45' });
    fly('m-ben', false, { flight:'Sky 101', airport:'PMC', date:'2026-12-28', time:'08:30' }, {});
    fly('m-hannah', true, { flight:'LATAM 285', airport:'PMC', date:'2026-12-28', time:'09:55' }, { flight:'LATAM 292', airport:'PMC', date:'2027-01-06', time:'07:20' });
    fly('m-leo', true, { flight:'LATAM 285', airport:'PMC', date:'2026-12-28', time:'09:55' }, {});
    const info = {};
    info[P] = { meetPlace:'Puerto Montt airport (PMC), outside arrivals', meetTime:'Dec 28 by 11:00 AM',
      airport:'Puerto Montt (PMC)', departAfter:'Jan 5 after 4:00 PM',
      notes:'We drive about 5 hours to the trailhead, with a lunch stop.\nBring your passport and a printed copy of your travel insurance.',
      byName:'Sam Okafor', at:'2026-11-01T15:00:00Z' };

    const msg = (id, at, author, text, thread) => ({ id, at, authorId:author.id, authorName:author.name, authorRole:author.role, text, thread:thread || null });
    const [sam, priya, jordan] = members[P];
    const ben2 = members[P][4], hannah = members[P][7], leo = members[P][6];
    const tess = members[A][0];
    const messages = {};
    messages[P] = [
      msg('x1', '2026-10-28T14:00:00Z', sam, 'Welcome to Patagonia, crew! Add your gear here by Nov 20 so we can check it. Pre-trip meeting details coming soon.'),
      msg('x2', '2026-10-30T16:20:00Z', jordan, 'Expect rain most days. A real rain shell matters more than anything else you pack.'),
      msg('x3', '2026-11-02T19:05:00Z', hannah, 'Anyone flying out of PHL on Dec 26? Would love a travel buddy.'),
      msg('x4', '2026-11-02T19:40:00Z', leo, 'Me! Let’s sort it out.'),
      msg('x5', '2026-10-28T17:10:00Z', ben2, 'Is my Kelty bag warm enough? It says 20 on the label.', 'm-ben'),
      msg('x6', '2026-10-28T18:00:00Z', priya, "The 20 is its lower limit. It's comfort-rated around 31°F, so it's borderline. Let's talk options at your 1-1.", 'm-ben')
    ];
    messages[A] = [
      msg('y1', '2026-10-29T15:00:00Z', tess, 'Hi all! Nights in the desert get cold. Add your gear by Feb 1 and we’ll take a look.')
    ];
    return { members, messages, info };
  }

  let db = null;
  function data(){
    if(db) return db;
    try{
      const raw = localStorage.getItem(KEY);
      if(raw) db = JSON.parse(raw);
    }catch(e){ db = null; }
    if(!db){ db = seed(); save(); }
    return db;
  }
  function save(){
    try{ localStorage.setItem(KEY, JSON.stringify(db)); }catch(e){ /* storage unavailable: keep it in memory */ }
  }
  function tripView(t, role){
    const view = { id:t.id, expeditionId:t.expeditionId, code:t.code, starts:t.starts, fallback:t.fallback,
      info:(data().info || {})[t.id] || null, features:(data().features || {})[t.id] || null };
    if(role === 'staff') view.staffCode = t.staffCode;
    return view;
  }
  function list(store, tripId){
    const d = data();
    if(!d[store][tripId]) d[store][tripId] = [];
    return d[store][tripId];
  }

  async function findCode(code){
    const c = normal(code);
    if(!c) return null;
    for(const t of TRIPS){
      if(c === t.code) return { trip:tripView(t, 'participant'), role:'participant' };
      if(c === t.staffCode) return { trip:tripView(t, 'staff'), role:'staff' };
    }
    return null;
  }
  async function saveMember(tripId, member){
    const members = list('members', tripId);
    const i = members.findIndex(m => m.id === member.id);
    if(i >= 0) members[i] = clone(member); else members.push(clone(member));
    save();
  }

  return {
    isDemo:true, needsAuth:false,
    normal, newId, gearSig, findCode, saveMember,
    // The demo remembers which made-up person you are in this browser.
    async myMembership(session){
      if(!session || !session.code) return null;
      const found = await findCode(session.code);
      if(!found || !list('members', found.trip.id).some(m => m.id === session.memberId)) return null;
      return { trip:found.trip, role:found.role, code:normal(session.code), memberId:session.memberId };
    },
    async joinTrip(code, member){
      const found = await findCode(code);
      if(!found) return null;
      const m = Object.assign({ id:newId('m') }, member);
      await saveMember(found.trip.id, m);
      return m.id;
    },
    async listMembers(tripId){ return clone(list('members', tripId)); },
    async myTrips(){ return []; },  // the demo puts each person on one trip
    async manageRemove(tripId, memberId){
      const d = data();
      d.members[tripId] = list('members', tripId).filter(m => m.id !== memberId);
      d.messages[tripId] = list('messages', tripId).filter(m => m.thread !== memberId)
        .map(m => m.authorId === memberId ? Object.assign(m, { authorId:null }) : m);
      save();
    },
    async manageUpdate(tripId, memberId, changes){
      const m = list('members', tripId).find(x => x.id === memberId);
      if(!m) throw new Error('That person is no longer on this trip.');
      if(changes.name != null) m.name = changes.name;
      if(changes.about != null) m.about = changes.about;
      if(changes.role){ m.role = changes.role; if(m.role === 'participant') m.bookingUrl = ''; }
      save();
    },
    async listMessages(tripId){ return clone(list('messages', tripId)); },
    async postMessage(tripId, message){
      const m = clone(message);
      // Anonymous: the demo keeps the author in anonOf, so they can still edit it.
      if(m.anonymous) Object.assign(m, { anonOf:m.authorId, authorId:null, authorName:'Anonymous', authorRole:'participant', thread:null });
      list('messages', tripId).push(m);
      save();
    },
    async editMessage(tripId, id, text){
      const m = list('messages', tripId).find(x => x.id === id);
      if(!m) throw new Error('not_yours');
      m.text = text; m.editedAt = new Date().toISOString();
      save();
    },
    async deleteMessage(tripId, id){
      const d = data();
      d.messages[tripId] = list('messages', tripId).filter(x => x.id !== id);
      save();
    },
    async setTripInfo(tripId, info, byName){
      const d = data();
      d.info = d.info || {};
      const clean = {};
      Object.keys(info).forEach(k => { if(info[k]) clean[k] = info[k]; });
      d.info[tripId] = Object.keys(clean).length ? Object.assign(clean, { byName, at:new Date().toISOString() }) : null;
      save();
      return clone(d.info[tripId]);
    },
    async setTripFeatures(tripId, features){
      const d = data();
      d.features = d.features || {};
      const off = {};
      ['oneOnOne', 'travel'].forEach(k => { if(features[k] === false) off[k] = false; });
      d.features[tripId] = Object.keys(off).length ? off : null;
      save();
      return clone(off);
    },
    reset(){
      db = null;
      try{ localStorage.removeItem(KEY); }catch(e){}
    }
  };
})();


// ---------- The real thing: Supabase ----------
const LiveTripData = (() => {
  let client = null;
  function sb(){
    if(!client){
      if(!window.supabase || !window.supabase.createClient) throw new Error('offline');
      client = window.supabase.createClient(TRIP_CONFIG.supabaseUrl, TRIP_CONFIG.supabaseAnonKey, {
        auth:{ persistSession:true, autoRefreshToken:true, detectSessionInUrl:true, flowType:'implicit' }
      });
    }
    return client;
  }
  async function run(query){
    const { data, error } = await query;
    if(error) throw error;
    return data;
  }
  const siteUrl = () => location.origin + location.pathname;
  const { normal } = DemoTripData;

  // Database rows, in the shape the screens expect.
  const memberOf = r => ({ id:r.id, name:r.name, about:r.about || '', role:r.role, bookingUrl:r.booking_url || '',
    gear:r.gear || {}, gearUpdatedAt:r.gear_updated_at || null, review:r.review || null,
    oneOnOne:r.one_on_one || null, joinedAt:r.joined_at, travel:r.travel || null, travelShared:!!r.travel_shared,
    gearPhotos:r.gear_photos || null, boardEmails:r.board_emails !== false });
  const messageOf = r => ({ id:r.id, at:r.at, authorId:r.author_id, authorName:r.author_name,
    authorRole:r.author_role, text:r.text, thread:r.thread, editedAt:r.edited_at || null, anonymous:!!r.anonymous });

  return {
    isDemo:false, needsAuth:true,
    normal, newId:DemoTripData.newId, gearSig:DemoTripData.gearSig,

    // Accounts
    async user(){
      const { data } = await sb().auth.getSession();
      return data && data.session ? data.session.user : null;
    },
    async signIn(email, password){ await run(sb().auth.signInWithPassword({ email, password })); },
    async signUp(email, password){
      const d = await run(sb().auth.signUp({ email, password, options:{ emailRedirectTo:siteUrl() } }));
      return { confirm:!d.session };
    },
    async sendReset(email){ await run(sb().auth.resetPasswordForEmail(email, { redirectTo:siteUrl() })); },
    async setPassword(password){ await run(sb().auth.updateUser({ password })); },
    async signOut(){ await sb().auth.signOut(); },

    // Trips
    async findCode(code){
      const c = normal(code);
      if(!c) return null;
      const d = await run(sb().rpc('find_trip_code', { p_code:c }));
      if(d && d.error === 'too_many') throw new Error('too_many');
      return d || null;
    },
    // The trip saved in this browser if you're still on it, otherwise your most recent.
    async myMembership(session){
      const d = await run(sb().rpc('my_trip', { p_trip:(session && session.tripId) || null }));
      return d ? { trip:d.trip, role:d.role, code:d.trip.code, memberId:d.memberId } : null;
    },
    async joinTrip(code, m){
      return run(sb().rpc('join_trip', { p_code:normal(code), p_name:m.name, p_about:m.about || '',
        p_role:m.role, p_booking_url:m.bookingUrl || null, p_gear:m.gear || {} }));
    },
    async listMembers(tripId){
      return (await run(sb().rpc('trip_members', { p_trip:tripId }))).map(memberOf);
    },
    async myTrips(){ return (await run(sb().rpc('my_trips'))) || []; },
    // Your own emails about new trip board posts (set_board_emails in setup.sql).
    async setBoardEmails(tripId, on){ await run(sb().rpc('set_board_emails', { p_trip:tripId, p_on:on })); },
    // Trips you're staff on, or every trip for super admins (program_dashboard in setup.sql).
    async programDashboard(){
      return ((await run(sb().rpc('program_dashboard'))) || []).map(x => Object.assign({}, x, { members:(x.members || []).map(memberOf) }));
    },
    // Super admins on the trip, or its VFs for participants and guides (can_manage in setup.sql).
    async manageRemove(tripId, memberId){ await run(sb().rpc('manage_remove_member', { p_member:memberId })); },
    async manageUpdate(tripId, memberId, c){
      await run(sb().rpc('manage_update_member', { p_member:memberId, p_name:c.name == null ? null : c.name,
        p_about:c.about == null ? null : c.about, p_role:c.role || null }));
    },
    // The database decides what actually changes (see members_guard in setup.sql).
    async saveMember(tripId, m){
      await run(sb().from('members').update({
        name:m.name, about:m.about || '', role:m.role, booking_url:m.bookingUrl || null,
        gear:m.gear || {}, gear_updated_at:m.gearUpdatedAt || null,
        one_on_one:m.oneOnOne || null, review:m.review || null,
        travel:m.travel || null, travel_shared:!!m.travelShared
      }).eq('id', m.id));
    },
    // Photos of your gear and its tags, for the staff check. Private: the gear-photos bucket only
    // lets you add or delete in your own folder, and only you and your trip's staff can open them.
    // kind is 'gear' or 'tag'. Returns your saved photos.
    async setGearPhoto(tripId, memberId, photos, cat, kind, blob){
      const path = `${tripId}/${memberId}/${cat}-${kind}-${Date.now()}.jpg`;
      const bucket = sb().storage.from('gear-photos');
      await run(bucket.upload(path, blob, { contentType:'image/jpeg', upsert:false }));
      const next = JSON.parse(JSON.stringify(photos || {}));
      const old = next[cat] && next[cat][kind] && next[cat][kind].path;
      next[cat] = Object.assign({}, next[cat], { [kind]:{ path, at:new Date().toISOString() } });
      let rows;
      try{ rows = await run(sb().from('members').update({ gear_photos:next }).eq('id', memberId).select('gear_photos')); }
      catch(e){ bucket.remove([path]).catch(() => {}); throw e; }
      if(old) bucket.remove([old]).catch(e => console.error(e));
      return rows && rows[0] ? rows[0].gear_photos : next;
    },
    async removeGearPhoto(tripId, memberId, photos, cat, kind){
      const next = JSON.parse(JSON.stringify(photos || {}));
      const old = next[cat] && next[cat][kind] && next[cat][kind].path;
      if(next[cat]){ delete next[cat][kind]; if(!Object.keys(next[cat]).length) delete next[cat]; }
      await run(sb().from('members').update({ gear_photos:Object.keys(next).length ? next : null }).eq('id', memberId));
      if(old) sb().storage.from('gear-photos').remove([old]).catch(e => console.error(e));
    },
    // Links that work for an hour, for photos you're allowed to see. Returns { path: url }.
    async gearPhotoUrls(paths){
      const data = await run(sb().storage.from('gear-photos').createSignedUrls(paths, 3600));
      const out = {};
      (data || []).forEach(d => { if(d && d.signedUrl && !d.error) out[d.path] = d.signedUrl; });
      return out;
    },
    // Your own messages only (messages_update / messages_delete in setup.sql). The database
    // quietly skips anyone else's, so an empty result means it wasn't yours.
    async editMessage(tripId, id, text){
      const rows = await run(sb().from('messages').update({ text }).eq('id', id).select('id'));
      if(!rows || !rows.length) throw new Error('not_yours');
    },
    async deleteMessage(tripId, id){
      const rows = await run(sb().from('messages').delete().eq('id', id).select('id'));
      if(!rows || !rows.length) throw new Error('not_yours');
    },
    // The trip's VFs and super admins only (set_trip_features in setup.sql). Returns what's off.
    async setTripFeatures(tripId, features){ return (await run(sb().rpc('set_trip_features', { p_trip:tripId, p_features:features }))) || {}; },
    // Staff only; the database signs it with their name (set_trip_info in setup.sql).
    async setTripInfo(tripId, info){
      return run(sb().rpc('set_trip_info', { p_trip:tripId, p_info:info }));
    },
    // Anonymous posts: which are yours, and (super admins only) who wrote them (board_extras in setup.sql).
    async listMessages(tripId){
      const [rows, extra] = await Promise.all([
        run(sb().from('messages').select('*').eq('trip_id', tripId).order('at')),
        sb().rpc('board_extras', { p_trip:tripId }).then(r => r.error ? null : r.data, () => null)]);
      const mine = new Set((extra && extra.mine) || []), authors = (extra && extra.authors) || {};
      return rows.map(r => Object.assign(messageOf(r), r.anonymous ? { mine:mine.has(r.id), realName:authors[r.id] || '' } : {}));
    },
    // Name, role, and time are filled in by the database. Anonymous posts go through post_anonymously.
    async postMessage(tripId, m){
      if(m.anonymous){ await run(sb().rpc('post_anonymously', { p_trip:tripId, p_text:m.text })); return; }
      await run(sb().from('messages').insert({ trip_id:tripId, author_id:m.authorId, author_name:'', author_role:'',
        thread:m.thread || null, text:m.text }));
    },

    // Super admins (listed in the admins table in Supabase). The database refuses these for anyone else.
    async isAdmin(){
      try{ return (await run(sb().rpc('is_admin'))) === true; }
      catch(e){ console.error(e); return false; }  // e.g. setup.sql hasn't been re-run yet
    },
    async adminTrips(){ return (await run(sb().rpc('admin_trips'))) || []; },
    async adminAddTrip(t){
      return run(sb().rpc('admin_add_trip', { p_expedition_id:t.expeditionId, p_code:normal(t.code),
        p_staff_code:normal(t.staffCode), p_starts:t.starts, p_ends:t.ends || null,
        p_name:t.name || null, p_location:t.location || null, p_dates:t.when || null }));
    },
    // name, location, and when are sent only for typed-in trips; otherwise they stay as they are.
    async adminUpdateTrip(t){
      await run(sb().rpc('admin_update_trip', { p_trip:t.id, p_code:normal(t.code),
        p_staff_code:normal(t.staffCode), p_starts:t.starts, p_ends:t.ends || null,
        p_name:t.name == null ? null : t.name, p_location:t.location == null ? null : t.location,
        p_dates:t.when == null ? null : t.when }));
    },
    async adminList(){ return (await run(sb().rpc('admin_list_admins'))) || []; },
    // Super admins: a trip's people, and removing one, without joining it (setup.sql).
    async adminTripPeople(tripId){ return (await run(sb().rpc('admin_trip_people', { p_trip:tripId }))) || []; },
    async adminDeleteTrip(tripId){ await run(sb().rpc('admin_delete_trip', { p_trip:tripId })); },
    async adminRemoveMember(memberId){ await run(sb().rpc('admin_remove_member', { p_member:memberId })); },
    async adminJoin(tripId, name){ return run(sb().rpc('admin_join_trip', { p_trip:tripId, p_name:name })); },
    async adminJoinAll(name){ return run(sb().rpc('admin_join_all', { p_name:name })); },
    async adminLeave(tripId){ await run(sb().rpc('admin_leave_trip', { p_trip:tripId })); },
    async adminAdd(email){ return (await run(sb().rpc('admin_add_admin', { p_email:email }))) || []; },
    async adminRemove(userId){ return (await run(sb().rpc('admin_remove_admin', { p_user:userId }))) || []; },

    // Trip photos live in the public trip-photos bucket, one folder per trip. Only super admins
    // can upload or delete there (storage policies in setup.sql).
    photoUrl(path){
      return TRIP_CONFIG.supabaseUrl + '/storage/v1/object/public/trip-photos/' + String(path).split('/').map(encodeURIComponent).join('/');
    },
    // blob: an image already resized to JPEG. Uploads it, points the trip at it, then deletes
    // the trip's old photo. Returns the saved photo.
    // With no blob, only the credit changes.
    async adminSetPhoto(tripId, blob, credit, oldPath){
      if(!blob) return run(sb().rpc('admin_set_trip_photo', { p_trip:tripId, p_path:oldPath, p_credit:credit || null }));
      const path = `${tripId}/photo-${Date.now()}.jpg`;
      await run(sb().storage.from('trip-photos').upload(path, blob, { contentType:'image/jpeg', cacheControl:'31536000', upsert:false }));
      let photo;
      try{ photo = await run(sb().rpc('admin_set_trip_photo', { p_trip:tripId, p_path:path, p_credit:credit || null })); }
      catch(e){ sb().storage.from('trip-photos').remove([path]).catch(() => {}); throw e; }
      if(oldPath) sb().storage.from('trip-photos').remove([oldPath]).catch(e => console.error(e));
      return photo;
    },
    // Back to the site's own photo for the expedition.
    async adminClearPhoto(tripId, oldPath){
      await run(sb().rpc('admin_set_trip_photo', { p_trip:tripId, p_path:null, p_credit:null }));
      if(oldPath) sb().storage.from('trip-photos').remove([oldPath]).catch(e => console.error(e));
    },
    // list = null goes back to the site's estimate. The database tidies and checks it (clean_gear_list).
    async adminSetGearList(tripId, list){ return run(sb().rpc('admin_set_gear_list', { p_trip:tripId, p_list:list })); },
    reset(){}
  };
})();

const TripData = TRIP_CONFIG.supabaseUrl && TRIP_CONFIG.supabaseAnonKey ? LiveTripData : DemoTripData;


const MyTrip = (() => {
  const SESSION_KEY = 'gearwrangler_tripSession';
  const ROLE_LABEL = { participant:'Participant', vf:'Venture Fellow', guide:'Guide', admin:'WLV admin' };
  const VIEWS = ['home', 'info', 'gear', 'travel', 'crew', 'messages', 'oneonone'];

  // Destination photos, matched to a trip by a word in its id. All from Wikimedia Commons.
  const PHOTOS = [
    { match:'vodudahue', file:'photos/vodudahue.jpg', credit:'Almonroth', license:'CC BY-SA 3.0', page:'https://commons.wikimedia.org/wiki/File:Parque_Pumal%C3%ADn.jpg' },
    { match:'atacama', file:'photos/atacama.jpg', credit:'Diego Delso', license:'CC BY-SA 4.0', page:'https://commons.wikimedia.org/wiki/File:Valle_de_la_Luna,_San_Pedro_de_Atacama,_Chile,_2016-02-01,_DD_160.JPG' },
    { match:'corsica', file:'photos/corsica.jpg', credit:'Hermes from mars', license:'CC BY-SA 3.0', page:'https://commons.wikimedia.org/wiki/File:GR20_Corsica_Montains-2.jpg' },
    { match:'marvels', file:'photos/merveilles.jpg', credit:'Eebie', license:'CC BY-SA 4.0', page:'https://commons.wikimedia.org/wiki/File:Vallee_des_Merveilles-Lac_superieure.jpg' },
    { match:'andes', file:'photos/plomo.jpg', credit:'Tijs Michels', license:'CC BY-SA 3.0', page:'https://commons.wikimedia.org/wiki/File:Cerro_del_Plomo_from_the_south-west.jpeg' },
    { match:'antarctica', file:'photos/antarctica.jpg', credit:'Hannes Grobe', license:'CC BY-SA 4.0', page:'https://commons.wikimedia.org/wiki/File:King-george-island_antarktis16_hg.jpg' },
    { match:'aotearoa', file:'photos/aotearoa.jpg', credit:'Christoph Strässler', license:'CC BY-SA 2.0', page:'https://commons.wikimedia.org/wiki/File:Routeburn_Track_(16352397300).jpg' },
    { match:'avellano', file:'photos/avellano.jpg', credit:'Ahti Heinla', license:'CC BY-SA 3.0', page:'https://commons.wikimedia.org/wiki/File:Cerro_Castillo.jpg' },
    { match:'sailing', file:'photos/sailing.jpg', credit:'giggel', license:'CC BY 3.0', page:'https://commons.wikimedia.org/wiki/File:Karibik_-_Brit._Jungferninseln_-_Little_Jost_van_Dyke_%E2%80%93_Green_Cay_and_Sandy_Spit_-_panoramio.jpg' }
  ];

  // Demo only: sign in as one of the sample people, to see each side of the trip.
  const DEMO_PEOPLE = [
    { id:'m-sam', name:'Sam Okafor', role:'vf', code:'PATAGONIA-STAFF' },
    { id:'m-jordan', name:'Jordan Reyes', role:'guide', code:'PATAGONIA-STAFF' },
    { id:'m-maya', name:'Maya R.', role:'participant', code:'PATAGONIA' },
    { id:'m-ben', name:'Ben Carter', role:'participant', code:'PATAGONIA' }
  ];

  let s = freshState();
  function freshState(){
    return { step:'code', view:'home', trip:null, role:null, code:null, me:null, members:[], messages:[],
      error:'', notice:'', msgTab:'board', thread:null, open:null, editing:false, loaded:false,
      checked:false, user:null, authMode:'signin', email:'', busy:false, travelEdit:false, infoEdit:false, editMsg:null, manage:null,
      admin:false, adminTrips:[], adminEdit:null, adminPanel:null, adminDraft:null, admins:[], adminError:'',
      myTrips:[], adminName:'', gearDraft:null, photoBusy:null, gearEdit:null, fixEdit:null,
      // Super admins viewing a trip as one of its participants: { realId, asId }, read-only.
      preview:null, previewPick:false };
  }

  // ---------- Session: which trip and which person, in this browser ----------
  function readSession(){
    try{ return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); }catch(e){ return null; }
  }
  function writeSession(value){
    try{
      if(value) localStorage.setItem(SESSION_KEY, JSON.stringify(value));
      else localStorage.removeItem(SESSION_KEY);
    }catch(e){}
  }
  function hasSession(){ return !!readSession(); }

  // Works out where this person is: signed out, signed in but not on a trip yet, or on a trip.
  // The saved session is only a hint for the nav (and who you are in the demo).
  async function resume(){
    s.checked = true;
    s.preview = null; s.previewPick = false;
    if(TripData.needsAuth){
      s.user = await TripData.user();
      if(!s.user){ writeSession(null); s.step = 'signin'; return false; }
      s.admin = TripData.isAdmin ? await TripData.isAdmin() : false;
    }
    const found = await TripData.myMembership(readSession());
    if(found){
      s.trip = found.trip; s.role = found.role; s.code = found.code;
      await refresh(found.memberId);
    }
    s.myTrips = found && s.me && TripData.myTrips ? await TripData.myTrips() : [];
    if(!found || !s.me){
      writeSession(null);
      s.trip = null; s.me = null; s.loaded = false;
      // Super admins who aren't on a trip land on Manage trips.
      if(s.step !== 'profile') s.step = 'code';
      if(s.admin && s.step === 'code') await loadAdmin();
      applyGearList(); refreshLinks(); buildTabs();
      return false;
    }
    writeSession({ code:found.code, memberId:found.memberId, tripId:found.trip.id });
    s.step = 'in';
    s.loaded = true;
    applyGearList(); refreshLinks(); buildTabs();
    return true;
  }
  async function refresh(memberId){
    const id = memberId || (s.preview ? s.preview.realId : s.me && s.me.id);
    s.members = await TripData.listMembers(s.trip.id);
    s.messages = (await TripData.listMessages(s.trip.id)).sort((a, b) => a.at.localeCompare(b.at));
    s.me = s.members.find(m => m.id === id) || null;
    if(s.preview && s.me){
      // Viewing as a participant: they become "me" for drawing the screens, read-only.
      let as = s.members.find(m => m.id === s.preview.asId);
      if(s.preview.asId === NEWCOMER){ as = newcomer(); s.members.push(as); }
      if(as && as.role === 'participant') s.me = as;
      else { s.preview = null; s.notice = 'That person is no longer a participant, so the preview ended.'; }
    } else s.preview = null;
    loadPhotoLinks();
  }

  // The trip itself (its trip info can change while you're here). Live only.
  async function refreshTrip(){
    const found = await TripData.myMembership(readSession());
    if(found && s.trip && found.trip.id === s.trip.id){ s.trip = found.trip; applyGearList(); }
  }

  // ---------- A trip's own gear list ----------
  // Super admins can give a trip its own gear list (Manage trips > Gear list). It replaces the
  // site's estimate for that trip here, and in My gear and Shop while you're on the trip, by
  // standing in for the expedition's gearNeeds in the list loaded from expeditions.json.
  const estimates = new Map();  // expedition id -> its gearNeeds from expeditions.json
  function estimateFor(expeditionId){
    if(estimates.has(expeditionId)) return estimates.get(expeditionId);
    const e = (expeditionList || []).find(x => x.id === expeditionId);
    return e ? e.gearNeeds || null : null;
  }
  function applyGearList(){
    if(!expeditionList) return;
    estimates.forEach((needs, id) => {
      const e = expeditionList.find(x => x.id === id);
      if(e){ if(needs) e.gearNeeds = needs; else delete e.gearNeeds; }
    });
    estimates.clear();
    const list = s.trip && s.trip.gearList;
    const e = list && expeditionList.find(x => x.id === s.trip.expeditionId);
    if(e){ estimates.set(e.id, e.gearNeeds || null); e.gearNeeds = list; }
  }
  const hasList = () => !!(s.trip && s.trip.gearList);

  // ---------- Sections a trip can turn off ----------
  // A trip's Venture Fellows and super admins can turn off 1-1s and Travel (set_trip_features
  // in setup.sql). Off only hides them: anything already saved stays.
  const SECTIONS = [['oneOnOne', '1-1s', 'Booking a short call with a Venture Fellow before the trip.', 'oneonone'],
    ['travel', 'Travel', 'Flights: everyone adds theirs, and can share them with the crew.', 'travel']];
  const sectionOn = (key, trip) => { trip = trip || s.trip; return !(trip && trip.features && trip.features[key] === false); };
  const viewOn = view => !SECTIONS.some(([key, , , v]) => v === view && !sectionOn(key));
  const canSetSections = () => !s.preview && !!s.me && (s.me.role === 'vf' || s.admin);
  const listWord = () => hasList() ? 'the gear list' : 'our estimate';

  // ---------- Small helpers ----------
  const isStaff = m => m && (m.role === 'vf' || m.role === 'guide' || m.role === 'admin');
  const participants = () => s.members.filter(m => m.role === 'participant');
  // Super admins on this trip manage anyone; its Venture Fellows manage participants and guides.
  // Mirrors can_manage in setup.sql, which is what actually decides.
  const canManageRole = role => !!s.me && !s.preview && (s.admin || (s.me.role === 'vf' && (role === 'participant' || role === 'guide')));
  const canManage = m => !!m && !!s.me && m.id !== s.me.id && canManageRole(m.role);
  const staffMembers = () => s.members.filter(isStaff);
  function initials(name){
    return String(name || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?';
  }
  function stamp(iso){
    const d = new Date(iso);
    if(isNaN(d)) return '';
    return d.toLocaleString('en-US', { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' });
  }
  function daysUntil(isoDate){
    const [y, m, d] = isoDate.split('-').map(Number);
    const start = new Date(y, m - 1, d);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return Math.round((start - today) / 86400000);
  }
  function expedition(){
    if(!s.trip) return null;
    const live = (expeditionList || []).find(e => e.id === s.trip.expeditionId);
    const exp = live || Object.assign({ id:s.trip.expeditionId }, s.trip.fallback);
    return s.trip.gearList ? Object.assign({}, exp, { gearNeeds:s.trip.gearList }) : exp;
  }
  // The trip's own photo if a super admin uploaded one, otherwise the site's photo for the expedition.
  function photoFor(exp, trip){
    trip = trip === undefined ? s.trip : trip;
    if(trip && trip.photo && trip.photo.path && TripData.photoUrl){
      return { file:TripData.photoUrl(trip.photo.path), credit:trip.photo.credit || '', own:true };
    }
    const id = (exp && exp.id) || '';
    return PHOTOS.find(p => id.includes(p.match)) || null;
  }

  // ---------- Viewing as a participant (super admins) ----------
  // Read-only: the screens are drawn as that participant sees them, and every change is refused.
  const NEWCOMER = 'preview-newcomer';
  function newcomer(){
    return { id:NEWCOMER, name:'New participant', about:'', role:'participant', gear:{}, gearUpdatedAt:null,
      review:null, oneOnOne:null, joinedAt:new Date().toISOString(), travel:null, travelShared:false };
  }
  const previewing = () => !!s.preview;
  function readOnly(){
    s.notice = 'You’re viewing this trip as a participant, so nothing can be changed here. Click <strong>Exit preview</strong> to make changes.';
    render();
    window.scrollTo({ top:0 });
  }
  // Wraps an action so it does nothing (but says why) while previewing.
  const ro = fn => (...args) => previewing() ? readOnly() : fn(...args);
  function inviteLink(code){
    return location.origin + location.pathname + '#trip=' + encodeURIComponent(code);
  }
  function personalLink(){
    return inviteLink(s.code) + '&me=' + encodeURIComponent(s.me.id);
  }
  function snapshot(){
    const gear = {};
    PERSONAL_GEAR.forEach(cat => { if(kitState[cat]) gear[cat] = JSON.parse(JSON.stringify(kitState[cat])); });
    return gear;
  }
  function val(id){
    const el = document.getElementById(id);
    return el ? el.value.trim() : '';
  }

  // ---------- Gear: the site's own check, plus the staff check ----------
  function gearCheck(member){
    const exp = expedition();
    if(!exp || !exp.gearNeeds) return null;
    const gear = member.gear || {};
    const rows = tripNeeds(exp.gearNeeds).map(n => {
      const entry = gear[n.cat] || null;
      if(entry && entry.rental) return { cat:n.cat, ok:true, rental:true, unknown:false, entry, problem:'', need:n };
      const unknown = !!entry && unrated(entry);
      const ok = !!entry && !unknown && meetsNeed(n.cat, entryLevel(n.cat, entry), n.required);
      const problem = ok || unknown ? '' : entry ? shortfallText(n.cat, n.required, entrySpecs(n.cat, entry)) : `Needs ${needPhrase(n.cat, n.text)}.`;
      return { cat:n.cat, ok, unknown, entry, problem, need:n };
    });
    return { rows, met:rows.filter(r => r.ok).length, unknown:rows.filter(r => r.unknown).length, total:rows.length };
  }
  // Typed in by name, not in GearWrangler's list, and no numbers from the tag: only staff can judge it.
  const unrated = entry => !!(entry && entry.custom && !entry.specs && !entry.level);
  // ---------- Staff checks, item by item ----------
  // review.items: { <item>: { s:'ok'|'fix', note, sig, by, at } }. sig fingerprints the item (what's
  // saved for it and its photos) when checked, so a change after the check shows up.
  function shortHash(str){
    let h = 5381;
    for(let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  function itemSig(member, key){
    const g = (member.gear || {})[key];
    const ph = (member.gearPhotos || {})[key] || {};
    const part = !g ? '-' : /^x-/.test(key) ? [g.name || '', hasPacked(member, key) ? 1 : 0].join(':')
      : [g.id, g.level || '', g.specs ? JSON.stringify(g.specs) : '', g.typed ? g.name : ''].join(':');
    return shortHash([part, (ph.gear || {}).path || '', (ph.tag || {}).path || ''].join('|'));
  }
  function reviewKeys(member){
    const check = gearCheck(member);
    return (check ? check.rows.filter(r => !r.rental).map(r => r.cat) : []).concat(packingItems().map(x => x.key));
  }
  function itemReview(member, key){
    const r = member.review && member.review.items && member.review.items[key];
    if(!r) return { state:'wait' };
    if(r.sig !== itemSig(member, key)) return { state:'changed', r };
    return { state:r.s === 'ok' ? 'ok' : 'fix', r };
  }
  function itemTally(member){
    const t = { ok:0, fix:0, changed:0, wait:0, total:0 };
    reviewKeys(member).forEach(k => { t[itemReview(member, k).state]++; t.total++; });
    return t;
  }
  function itemReviewHtml(member, key, staff){
    const ir = itemReview(member, key);
    const r = ir.r;
    const line = ir.state === 'ok' ? `<span class="ir ok">✓ OK${r.by ? ` · ${esc(r.by)}` : ''}</span>`
      : ir.state === 'fix' ? `<span class="ir fix">Needs a fix${r.by ? ` · ${esc(r.by)}` : ''}</span>${r.note ? `<span class="ir-note">“${esc(r.note)}”</span>` : ''}`
      : ir.state === 'changed' ? `<span class="ir changed">Changed since ${esc(r.by || 'staff')} checked it</span>` : '';
    if(!staff) return line ? `<div class="item-review">${line}</div>` : '';
    if(s.fixEdit === member.id + ':' + key) return `<div class="item-review">${line}<div class="fix-form">
        <label class="plan-label" for="fixNote">What needs fixing? <span class="optional">(they'll see this)</span></label>
        <input type="text" class="search-box" id="fixNote" maxlength="300" autocomplete="off" value="${esc(ir.state === 'fix' && r.note || '')}" placeholder="Bring 3 pairs, not 2.">
        <div class="button-row"><button class="btn small" onclick="MyTrip.saveFix('${member.id}','${key}')">Save</button>
        <button class="btn secondary small" onclick="MyTrip.openFix(null)">Cancel</button></div></div></div>`;
    return `<div class="item-review">${line}<span class="ir-actions">
      ${ir.state !== 'ok' ? `<button class="btn secondary small" onclick="MyTrip.checkItem('${member.id}','${key}','ok')">OK</button>` : ''}
      <button class="btn secondary small" onclick="MyTrip.openFix('${member.id}','${key}')">${ir.state === 'fix' ? 'Edit note' : 'Needs a fix'}</button>
      ${ir.state === 'ok' || ir.state === 'fix' ? `<button class="link-btn-plain" onclick="MyTrip.checkItem('${member.id}','${key}',null)">Undo</button>` : ''}
    </span></div>`;
  }
  // Saves the staff check; the overall status follows from the items.
  async function saveItemChecks(member, items, note){
    const old = member.review || {};
    const review = { items, note:note !== undefined ? note : (old.note || ''), byId:s.me.id, byName:s.me.name,
      at:new Date().toISOString(), gearSig:TripData.gearSig(member.gear) };
    const copy = Object.assign({}, member, { review });
    const t = itemTally(copy);
    review.status = t.fix ? 'changes' : t.total && t.ok === t.total ? 'verified' : 'partial';
    await TripData.saveMember(s.trip.id, copy);
    s.fixEdit = null;
    await refresh();
    render();
  }
  const itemsOf = m => JSON.parse(JSON.stringify((m.review && m.review.items) || {}));
  function checkItem(memberId, key, status){
    const m = s.members.find(x => x.id === memberId);
    if(!m || s.busy) return;
    const items = itemsOf(m);
    if(status) items[key] = { s:status, sig:itemSig(m, key) }; else delete items[key];
    return saveItemChecks(m, items);
  }
  function openFix(memberId, key){
    s.fixEdit = memberId ? memberId + ':' + key : null;
    render();
    const el = document.getElementById('fixNote');
    if(el) el.focus();
  }
  function saveFix(memberId, key){
    const m = s.members.find(x => x.id === memberId);
    if(!m) return;
    const items = itemsOf(m);
    items[key] = { s:'fix', note:val('fixNote'), sig:itemSig(m, key) };
    return saveItemChecks(m, items);
  }
  async function markAllOk(memberId){
    const m = s.members.find(x => x.id === memberId);
    if(!m) return;
    const keys = reviewKeys(m);
    const check = gearCheck(m);
    const short = check ? check.rows.filter(r => !r.ok && !r.unknown).length : 0;
    const fixes = keys.filter(k => itemReview(m, k).state === 'fix').length;
    const notes = [short ? `${short} that the site says may not meet the need` : '', fixes ? `${fixes} marked “Needs a fix”` : ''].filter(Boolean);
    if(notes.length && !confirm(`This includes ${notes.join(' and ')}. Mark everything OK anyway?`)) return;
    const items = itemsOf(m);
    keys.forEach(k => { if(itemReview(m, k).state !== 'ok') items[k] = { s:'ok', sig:itemSig(m, k) }; });
    await saveItemChecks(m, items);
    s.notice = `Everything on ${esc(m.name)}'s list is marked OK.`;
    render();
  }
  async function saveReviewNote(memberId){
    const m = s.members.find(x => x.id === memberId);
    if(!m) return;
    await saveItemChecks(m, itemsOf(m), val('note-' + memberId));
    s.notice = `Note saved for ${esc(m.name)}.`;
    render();
  }
  function tallyText(t){
    return [t.ok ? `${t.ok} OK` : '', t.fix ? `${t.fix} need${t.fix === 1 ? 's' : ''} a fix` : '', t.changed ? `${t.changed} changed` : '',
      t.wait ? `${t.wait} not checked` : ''].filter(Boolean).join(' · ');
  }

  function reviewState(member){
    const r = member.review;
    if(!r) return { key:'wait', label:'Not checked yet' };
    if(r.items){
      const t = itemTally(member);
      if(t.fix) return { key:'warn', label:'Changes requested' };
      if(t.changed) return { key:'changed', label:'Changed since checked' };
      if(t.total && t.ok === t.total) return { key:'ok', label:'Verified' };
      return { key:'wait', label:t.ok ? `Checked ${t.ok} of ${t.total}` : 'Not checked yet' };
    }
    if(r.gearSig !== TripData.gearSig(member.gear)) return { key:'changed', label:'Changed since checked' };
    return r.status === 'verified' ? { key:'ok', label:'Verified' } : { key:'warn', label:'Changes requested' };
  }
  function chip(state){
    const cls = state.key === 'ok' ? 'ok' : state.key === 'warn' ? 'warn' : 'wait';
    return `<span class="chip ${cls}">${esc(state.label)}</span>`;
  }
  // member and photos: whose gear photos to show, and 'edit' (yours) or 'view' (staff, or a preview).
  function checkListHtml(check, member, photos){
    const edit = photos === 'edit';
    return `<ul class="check-list">` + check.rows.map(r => r.rental ? rentalRowHtml(r, edit) : `<li class="${r.ok ? 'ok' : r.unknown ? 'unknown' : 'warn'}">
        <span class="check-mark" aria-hidden="true">${r.ok ? '✓' : r.unknown ? '?' : '✗'}</span>
        <div class="check-body"><div class="check-cat">${esc(gearLabel(r.cat))}</div>
        <div class="check-name">${r.entry ? esc(r.entry.name) : 'Nothing added'}</div>
        ${edit && RENTABLE.includes(r.cat) ? rentToggleHtml(r.cat, false) : ''}
        ${r.problem ? `<div class="check-problem">${esc(r.problem)}</div>` : ''}
        ${member ? itemReviewHtml(member, r.cat, photos === 'staff') : ''}
        ${r.unknown ? `<div class="check-unknown">${edit ? 'Not in GearWrangler’s list, so your staff will check it. Photos help.' : 'Not in GearWrangler’s list, so the site can’t check it. See the photos.'}</div>` : ''}
        ${edit ? gearActionsHtml(r) : ''}
        ${edit && s.gearEdit === r.cat ? gearEditorHtml(r) : ''}
        ${member && photos ? gearPhotosHtml(member, r.cat, photos) : ''}</div>
        <span class="sr-only">${r.ok ? 'Meets the need' : r.unknown ? 'For staff to check' : 'Does not meet the need'}</span>
      </li>`).join('') + `</ul>`;
  }

  // ---------- Renting from WLV ----------
  // Participants can rent these from WLV instead of bringing their own. A rental counts as
  // meeting the need, and staff don't check it; gear people bring themselves gets checked.
  const RENTABLE = ['bag', 'pad', 'pack', 'headlamp'];
  const RENTAL_NAME = 'Renting from WLV';
  const isRental = (m, cat) => !!((m.gear || {})[cat] && m.gear[cat].rental);
  function rentToggleHtml(cat, on){
    return `<label class="rent-toggle"><input type="checkbox"${on ? ' checked' : ''} onchange="MyTrip.setRental('${cat}', this.checked)">
      <span>I'm renting this from WLV</span></label>`;
  }
  function rentalRowHtml(r, edit){
    return `<li class="ok rental">
      <span class="check-mark" aria-hidden="true">R</span>
      <div class="check-body"><div class="check-cat">${esc(gearLabel(r.cat))}</div>
      <div class="check-name">${RENTAL_NAME}</div>
      ${edit ? rentToggleHtml(r.cat, true) + `<div class="fine-print">WLV provides this one, so there's nothing to add or check. Untick it if you're bringing your own.</div>`
        : `<div class="fine-print">Nothing to check: WLV provides it.</div>`}
      </div>
      <span class="sr-only">Renting from WLV</span>
    </li>`;
  }
  async function setRental(cat, on){
    if(!s.me) return;
    const own = (s.me.gear || {})[cat];
    if(on && own && !own.rental && !confirm(`You've added ${own.name}. Rent from WLV instead?`)){ render(); return; }
    const label = gearLabel(cat).toLowerCase();
    await saveTripGear(cat, on ? { id:'rent-' + cat, name:RENTAL_NAME, rental:true, source:'rental', categoryLabel:CATEGORIES[cat].label } : null,
      on ? `You're renting a ${esc(label)} from WLV.` : `You're no longer renting a ${esc(label)}. Add your own below.`);
  }
  // Who's renting what, for the trip's staff.
  function rentalsHtml(people){
    const check = people.length ? gearCheck(people[0]) : null;
    const cats = RENTABLE.filter(cat => check && check.rows.some(r => r.cat === cat));
    const rows = cats.map(cat => ({ cat, who:people.filter(m => isRental(m, cat)) })).filter(x => x.who.length);
    if(!rows.length) return '';
    return `<div class="review-card rentals"><div class="review-head"><strong>Renting from WLV</strong></div>
      <ul class="rental-list">${rows.map(x => `<li><strong>${esc(gearLabel(x.cat))}: ${x.who.length}</strong>
        <span class="fine-print">${x.who.map(m => esc(m.name)).join(', ')}</span></li>`).join('')}</ul></div>`;
  }

  // ---------- Adding your gear, inside this trip ----------
  // Saved on your trip profile only; GearWrangler's own My gear is separate.
  function gearActionsHtml(r){
    if(s.gearEdit === r.cat) return '';
    return `<div class="gear-actions">
      <button class="btn small${r.entry ? ' secondary' : ''}" onclick="MyTrip.editTripGear('${r.cat}')">${r.entry ? 'Change' : 'Add'}</button>
      <button class="btn secondary small" onclick="MyTrip.shopTripGear('${r.cat}')">Shop</button>
      ${r.entry ? `<button class="link-btn-plain" onclick="MyTrip.removeTripGear('${r.cat}')">Remove</button>` : ''}
    </div>`;
  }
  function gearEditorHtml(r){
    const cat = r.cat;
    const fields = TAG_FIELDS[cat] || [];
    const typed = r.entry && r.entry.custom ? (r.entry.typedName || '') : '';
    const specs = (r.entry && r.entry.custom && r.entry.specs) || {};
    return `<div class="trip-gear-editor">
      <label class="plan-label" for="tgName">What is it?</label>
      <input type="text" class="search-box" id="tgName" maxlength="80" autocomplete="off" value="${esc(typed)}"
        placeholder="Brand and model, like ${esc(exampleName(cat))}" oninput="MyTrip.tripGearSearch('${cat}', this.value)">
      <div id="tgResults" aria-live="polite">${typed ? matchesHtml(cat, typed) : ''}</div>
      <div class="tg-typed">
        <div class="plan-label">Not in the list? Save it as you typed it</div>
        ${fields.length ? `<p class="fine-print">If the tag shows ${fields.length > 1 ? 'these numbers' : 'this number'}, add ${fields.length > 1 ? 'them' : 'it'} so the site can check it. Otherwise your staff will, from your photos.</p>
        <div class="tag-fields">${fields.map(f => `<label>${esc(f.label)}<input type="number" step="any" class="owned-select" id="tg-${f.key}" value="${specs[f.key] != null ? specs[f.key] : ''}"></label>`).join('')}</div>`
        : `<p class="fine-print">Your staff will check it, from your photos.</p>`}
        <p class="form-error" id="tgError" role="alert"></p>
        <div class="button-row"><button class="btn small" onclick="MyTrip.saveTypedGear('${cat}')">Save</button>
        <button class="btn secondary small" onclick="MyTrip.editTripGear(null)">Cancel</button></div>
      </div>
    </div>`;
  }
  function exampleName(cat){
    const p = allProducts(CATEGORIES[cat])[0];
    return p ? p.name : 'its brand and model';
  }
  // Products in GearWrangler's list that match what's typed, and whether each fits this trip.
  function matchesHtml(cat, text){
    const q = text.trim().toLowerCase();
    if(q.length < 2) return '';
    const words = q.split(/\s+/);
    const matches = allProducts(CATEGORIES[cat]).filter(p => { const n = p.name.toLowerCase(); return words.every(w => n.includes(w)); }).slice(0, 5);
    if(!matches.length) return `<p class="search-hint">No match in GearWrangler's list.</p>`;
    const need = tripNeeds(expedition().gearNeeds).find(n => n.cat === cat);
    return `<div class="plan-label">In GearWrangler's list</div>` + matches.map(p => {
      const fits = !need || meetsNeed(cat, tripLevel(cat, p), need.required);
      return `<div class="gear-result">
        <div><div class="kit-name">${esc(p.name)}</div>
        <div class="fit-note ${fits ? 'ok' : 'warn'}">${fits ? '✓ Good for this trip' : esc(shortfallText(cat, need.required, p))}</div></div>
        <button class="btn small" onclick="MyTrip.pickTripGear('${cat}','${esc(p.id)}')">This is mine</button>
      </div>`;
    }).join('');
  }
  function tripGearSearch(cat, text){
    const box = document.getElementById('tgResults');
    if(box) box.innerHTML = matchesHtml(cat, text);
  }
  function editTripGear(cat){
    s.gearEdit = cat; s.notice = '';
    render();
    const input = cat && (document.getElementById('tgName') || document.getElementById('pkText'));
    if(input){ input.focus(); input.scrollIntoView({ block:'center' }); }
  }
  // Saves one kind of gear (or removes it, with null) on your trip profile.
  async function saveTripGear(cat, entry, notice){
    if(s.busy || !s.me) return;
    s.busy = true;
    const gear = JSON.parse(JSON.stringify(s.me.gear || {}));
    if(entry) gear[cat] = entry; else delete gear[cat];
    const before = { gear:s.me.gear, at:s.me.gearUpdatedAt };
    s.me.gear = gear; s.me.gearUpdatedAt = new Date().toISOString();
    try{ await TripData.saveMember(s.trip.id, s.me); }
    catch(e){ s.me.gear = before.gear; s.me.gearUpdatedAt = before.at; throw e; }
    finally{ s.busy = false; }
    s.gearEdit = null;
    await refresh();
    s.notice = notice;
    render();
  }
  function pickTripGear(cat, productId){
    const product = allProducts(CATEGORIES[cat]).find(p => p.id === productId);
    if(!product) return;
    return saveTripGear(cat, kitEntryFor(cat, product), `Saved ${esc(product.name)} as your ${esc(gearLabel(cat).toLowerCase())}.`);
  }
  function saveTypedGear(cat){
    const name = val('tgName').replace(/\s+/g, ' ');
    if(name.length < 2){
      document.getElementById('tgError').textContent = 'Type its name first.';
      document.getElementById('tgName').focus();
      return;
    }
    const fields = TAG_FIELDS[cat] || [];
    const specs = {};
    fields.forEach(f => { const v = parseFloat(val('tg-' + f.key)); if(!isNaN(v)) specs[f.key] = v; });
    const rated = fields.length && specs[fields[0].key] != null;
    if(rated && (cat === 'jacket' || cat === 'rainpants')) specs.durability = 3;
    const entry = { id:'owned-' + cat, name, typedName:name, custom:true, typed:true,
      price:null, weight_oz:specs.weight_oz || null, source:'owned', categoryLabel:CATEGORIES[cat].label };
    if(rated){
      entry.specs = specs;
      const level = gearLevel(cat, specs);
      if(level >= 0) entry.level = CATEGORIES[cat].sizing.options[level].value;
    }
    return saveTripGear(cat, entry, `Saved your ${esc(gearLabel(cat).toLowerCase())}.`);
  }
  async function removeTripGear(cat){
    if(!confirm(`Remove your ${gearLabel(cat).toLowerCase()} from this trip?`)) return;
    return saveTripGear(cat, null, `Removed your ${esc(gearLabel(cat).toLowerCase())}.`);
  }
  // GearWrangler's Shop, set to this trip's needs. What you pick comes back to this trip.
  function shopTripGear(cat){
    const exp = expedition();
    if(!exp || !exp.gearNeeds) return;
    shopForMyTrip(cat, exp);
  }
  async function useShopItem(cat, itemId){
    const item = (lastResults || []).find(r => r.id === itemId);
    if(!item || !s.me) return;
    await saveTripGear(cat, kitEntryFor(cat, item), `Saved ${esc(item.name)} as your ${esc(gearLabel(cat).toLowerCase())}.`);
    const notice = s.notice;
    endTripShop();
    await open('gear');
    s.notice = notice;
    render();
  }
  // One time, if you'd planned gear in GearWrangler before: copy it to this trip.
  function kitToCopy(){
    if(!s.me || previewing() || Object.keys(s.me.gear || {}).length) return 0;
    return PERSONAL_GEAR.filter(cat => kitState[cat]).length;
  }
  async function copyKit(){
    if(s.busy || !kitToCopy()) return;
    s.busy = true;
    try{
      s.me.gear = snapshot(); s.me.gearUpdatedAt = new Date().toISOString();
      await TripData.saveMember(s.trip.id, s.me);
    } finally { s.busy = false; }
    await refresh();
    s.notice = 'Copied your gear from GearWrangler. Changes here stay with this trip.';
    render();
  }
  // ---------- Gear photos: a photo of each item and of its tag, for the staff check ----------
  // Private (the gear-photos bucket in setup.sql). Shown through links that work for an hour.
  const PHOTO_KINDS = [['gear', 'Photo of the gear', 'Gear'], ['tag', 'Photo of the tag', 'Tag']];
  const photoLinks = {};  // path -> { url, at }
  const itemLabel = key => /^x-/.test(key) ? ((packingItems().find(x => x.key === key) || {}).name || 'item') : gearLabel(key);
  const photoCount = m => Object.values(m.gearPhotos || {}).reduce((n, c) => n + Object.keys(c || {}).length, 0);
  function gearPhotosHtml(member, cat, mode){
    if(!TripData.setGearPhoto) return '';  // the demo has nowhere to keep photos
    const mine = (member.gearPhotos || {})[cat] || {};
    const edit = mode === 'edit';
    const picker = (cat, kind, text) => `<input type="file" accept="image/*" class="sr-only" onchange="MyTrip.uploadGearPhoto('${cat}','${kind}',this)" aria-label="${esc(text)}">`;
    const kinds = /^x-/.test(cat) ? [['gear', 'Photo', 'Photo']] : PHOTO_KINDS;
    const slots = kinds.map(([kind, label, short]) => {
      const photo = mine[kind];
      const busy = s.photoBusy === cat + '-' + kind;
      if(busy) return `<span class="photo-add busy" role="status">Uploading…</span>`;
      if(photo && photo.path){
        const link = photoLinks[photo.path];
        return `<div class="photo-slot">
          <a class="gear-photo" data-photo-path="${esc(photo.path)}" target="_blank" rel="noopener"${link ? ` href="${esc(link.url)}"` : ''}>
            <img alt="${esc(short + ': ' + itemLabel(cat) + ', ' + member.name)}"${link ? ` src="${esc(link.url)}"` : ''}></a>
          <span class="photo-slot-label">${short}${photo.at ? ` · ${esc(shortStamp(photo.at))}` : ''}</span>
          ${edit ? `<span class="photo-slot-actions"><label class="link-btn-plain">Replace${picker(cat, kind, 'Replace ' + label.toLowerCase())}</label>
            <button class="link-btn-plain" onclick="MyTrip.removeGearPhoto('${cat}','${kind}')">Remove</button></span>` : ''}</div>`;
      }
      return edit ? `<label class="photo-add">+ ${label}${picker(cat, kind, label + ': ' + itemLabel(cat))}</label>` : '';
    }).join('');
    return slots ? `<div class="gear-photos">${slots}</div>` : '';
  }
  function shortStamp(iso){
    const d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month:'short', day:'numeric' });
  }
  // Fetch links for photos that don't have one yet (or soon expire), then fill them in on the page.
  async function loadPhotoLinks(){
    if(!TripData.gearPhotoUrls) return;
    const now = Date.now();
    const want = [];
    s.members.forEach(m => Object.values(m.gearPhotos || {}).forEach(c => Object.values(c || {}).forEach(p => {
      if(p && p.path && (!photoLinks[p.path] || now - photoLinks[p.path].at > 50 * 60000)) want.push(p.path);
    })));
    if(!want.length) return;
    try{
      const urls = await TripData.gearPhotoUrls(want);
      Object.keys(urls).forEach(path => { photoLinks[path] = { url:urls[path], at:now }; });
    }catch(e){ console.error('Could not load gear photos', e); return; }
    showPhotoLinks();
  }
  // Without re-drawing the page, so nothing being typed is lost.
  function showPhotoLinks(){
    document.querySelectorAll('[data-photo-path]').forEach(a => {
      const link = photoLinks[a.getAttribute('data-photo-path')];
      if(!link) return;
      a.href = link.url;
      const img = a.querySelector('img');
      if(img && img.getAttribute('src') !== link.url) img.src = link.url;
    });
  }
  async function uploadGearPhoto(cat, kind, input){
    const file = input && input.files && input.files[0];
    if(!file || s.busy || s.photoBusy || !s.me) return;
    if(file.size > 40 * 1024 * 1024){ s.notice = 'That photo is too big. Pick one under 40 MB.'; render(); return; }
    s.photoBusy = cat + '-' + kind; s.notice = '';
    render();
    try{
      const blob = await shrinkPhoto(file);
      s.me.gearPhotos = await TripData.setGearPhoto(s.trip.id, s.me.id, s.me.gearPhotos, cat, kind, blob);
      if(/^x-/.test(cat) && !hasPacked(s.me, cat)) await togglePacked(cat, true);
    } finally { s.photoBusy = null; }
    await refresh();
    s.notice = `${kind === 'tag' ? 'Tag photo' : 'Photo'} added for ${/^x-/.test(cat) ? esc(itemLabel(cat)) : 'your ' + esc(gearLabel(cat).toLowerCase())}. Your staff can see it.`;
    render();
  }
  async function removeGearPhoto(cat, kind){
    if(s.busy || !s.me || !confirm('Remove this photo? Your staff won’t see it anymore.')) return;
    s.busy = true;
    try{ await TripData.removeGearPhoto(s.trip.id, s.me.id, s.me.gearPhotos, cat, kind); }
    finally{ s.busy = false; }
    await refresh();
    s.notice = 'Photo removed.';
    render();
  }

  function lastThreadMessage(memberId){
    const thread = s.messages.filter(m => m.thread === memberId);
    return thread.length ? thread[thread.length - 1] : null;
  }
  function awaitingReply(memberId){
    const last = lastThreadMessage(memberId);
    return !!last && last.authorRole === 'participant';
  }

  // ---------- Screens ----------
  async function open(view){
    if(view && VIEWS.includes(view)) s.view = view;
    s.notice = '';
    updateProgress(null);
    if(!s.checked){
      s.step = 'loading';
      render();
      showScreen('trip');
      try{ await resume(); }
      catch(e){ console.error(e); s.checked = false; s.step = 'error'; s.error = friendly(e); }
      render();
      focusHeading(document.getElementById('screen-trip'));
      return;
    }
    render();
    showScreen('trip');
    navSync();
  }
  function go(view){
    s.view = viewOn(view) ? view : 'home';
    s.notice = '';
    s.editing = false; s.travelEdit = false; s.infoEdit = false; s.editMsg = null; s.manage = null; s.error = ''; s.gearEdit = null; s.fixEdit = null;
    render();
    const tabs = document.querySelector('.trip-tabs');
    if(tabs && view !== 'home') tabs.scrollIntoView({ block:'start' });
    else window.scrollTo({ top:0 });
    // Pick up what others have posted or changed since.
    if(!TripData.isDemo && s.step === 'in') Promise.all([refresh(), refreshTrip()]).then(render).catch(e => console.error(e));
  }
  function render(){
    const el = document.getElementById('tripContent');
    if(!el) return;
    if(s.step === 'in' && s.view === 'messages' && s.msgTab === 'board') markBoardSeen();
    if(s.step === 'signin') el.innerHTML = authHtml();
    else if(s.step === 'loading' || s.step === 'error') el.innerHTML = statusHtml();
    else if(s.step === 'code') el.innerHTML = codeHtml();
    else if(s.step === 'profile') el.innerHTML = profileHtml();
    else if(s.step === 'admin') el.innerHTML = adminHtml();
    else if(s.step === 'trips') el.innerHTML = tripsHtml();
    else if(s.step === 'dash') el.innerHTML = dashHtml();
    else el.innerHTML = shellHtml();
    showPhotoLinks();
    navSync();
    keepTabInView();
  }
  // Phones: the tab row scrolls sideways; keep the open tab visible (without moving the page).
  function keepTabInView(){
    const bar = document.querySelector('.trip-tabs'), tab = bar && bar.querySelector('.trip-tab.active');
    if(!tab || bar.scrollWidth <= bar.clientWidth) return;
    bar.scrollLeft = Math.max(0, tab.offsetLeft - (bar.clientWidth - tab.offsetWidth) / 2);
  }

  // ---------- Browser Back and Forward (with window.Nav in index.html) ----------
  // Each tab, conversation, and page here is a step in the browser's history.
  const NAV_STEPS = ['in', 'trips', 'dash', 'admin', 'code', 'profile', 'signin'];
  function navState(){
    const st = { trip:true, step:s.step };
    if(s.step === 'in'){
      st.view = s.view;
      if(s.view === 'messages'){ st.msgTab = s.msgTab; if(s.thread) st.thread = s.thread; }
      if(s.view === 'gear' && s.open) st.open = s.open;
    }
    return st;
  }
  function navSync(){
    if(!window.Nav || !NAV_STEPS.includes(s.step)) return;
    const el = document.getElementById('screen-trip');
    if(!el || !el.classList.contains('active')) return;
    // Signing in or entering a code isn't a place to come back to: the trip takes its spot.
    const cur = history.state || {};
    const replace = s.step === 'in' && !!cur.trip && ['signin', 'code', 'profile'].includes(cur.step);
    window.Nav.push(navState(), replace);
  }
  // Back or Forward landed on one of ours: show it, or the nearest thing that still makes sense.
  async function restoreNav(st){
    s.notice = ''; s.error = '';
    s.editing = false; s.travelEdit = false; s.infoEdit = false; s.editMsg = null; s.manage = null; s.gearEdit = null; s.fixEdit = null;
    s.previewPick = false;
    const onTrip = () => { const el = document.getElementById('screen-trip'); return el && el.classList.contains('active'); };
    if(st.step === 'in' && s.me){
      s.step = 'in';
      s.view = viewOn(st.view) ? st.view : 'home';
      s.msgTab = st.msgTab || 'board';
      s.thread = st.thread || null;
      s.open = st.open || null;
    } else if(st.step === 'dash' && s.dash){
      s.step = 'dash';
    } else if(st.step === 'trips' && s.myTrips && s.myTrips.length){
      s.step = 'trips';
    } else if(st.step === 'admin' && s.admin && s.adminTrips){
      s.step = 'admin';
    } else {
      await open();
      return;
    }
    updateProgress(null);
    render();
    if(!onTrip()) showScreen('trip');
    window.scrollTo({ top:0 });
  }

  // Plain-language versions of what the server says.
  function friendly(e){
    const msg = String((e && (e.message || e.error_description)) || e || '');
    const code = (e && e.code) || '';
    if(e && e.plain) return msg;  // written for people already (plainError)
    if(msg === 'too_many') return 'Too many wrong codes. Wait an hour, then try again.';
    if(/bucket not found/i.test(msg) || code === 'PGRST202' || /could not find the function/i.test(msg)) return 'The database needs updating: run the latest supabase/setup.sql in Supabase, then try again.';
    if(/row-level security|unauthorized/i.test(msg)) return "You don't have permission to do that. Try signing out and back in.";
    if(/payload too large|exceeded the maximum allowed size/i.test(msg)) return 'That photo is too big. Try another one.';
    if(msg === 'not_yours') return "That message couldn't be changed. It may already be deleted. You can only change your own.";
    if(/invalid login credentials/i.test(msg)) return "That email and password don't match.";
    if(/already (been )?registered|already exists/i.test(msg) || code === 'user_already_exists') return 'That email already has an account. Sign in instead.';
    if(/email not confirmed/i.test(msg)) return 'Confirm your email first: check your inbox.';
    if(/rate limit|too many requests/i.test(msg) || /rate_limit/.test(code)) return 'Too many tries just now. Wait a few minutes, then try again.';
    if(/should be different|same as the old/i.test(msg)) return 'Pick a password you haven’t used here before.';
    if(/password/i.test(msg) && /(at least|short|weak)/i.test(msg)) return 'Pick a stronger password: at least 8 characters.';
    if(/email/i.test(msg) && /invalid/i.test(msg)) return 'Check the email address.';
    if(/session.*missing|jwt|not authenticated|sign in first/i.test(msg)) return 'Your sign-in expired. Sign in again.';
    if(/fetch|network|offline|load failed/i.test(msg)) return "Couldn't reach the server. Check your connection and try again.";
    if(code === 'P0001' && msg) return msg;  // a plain-language message written in setup.sql
    return 'Something went wrong. Try again.';
  }

  const plainError = msg => Object.assign(new Error(msg), { plain:true });

  // Loading, or the server couldn't be reached.
  function statusHtml(){
    const failed = s.step === 'error';
    return `<div class="trip-shell"><div class="join-stage"><div class="join-card">
      <span class="back-link" onclick="goToHero()">← Handbook</span>
      ${failed ? `<h1 class="question">Couldn't open your trip.</h1>
        <p class="subtext">${esc(s.error)}</p>
        <button class="btn" onclick="MyTrip.open()">Try again</button>`
      : `<p class="subtext" role="status">Loading…</p>`}
      </div></div></div>`;
  }

  // Step 0 (real site only): sign in or create an account.
  function authHtml(){
    const mode = s.authMode;
    const title = { signin:'Log into your expedition.', signup:'Create your account.', reset:'Reset your password.', newpassword:'Pick a new password.' }[mode];
    const sub = { signin:"First time here? Choose Create account above. Your trip code comes next.",
      signup:'Any email works. Your trip code comes next.', reset:"We'll email you a link to pick a new one.",
      newpassword:'At least 8 characters.' }[mode];
    const button = { signin:'Sign in', signup:'Create account', reset:'Email me a link', newpassword:'Save password' }[mode];
    const askEmail = mode !== 'newpassword';
    const askPassword = mode !== 'reset';
    const links = {
      signin:`<span class="text-link" onclick="MyTrip.authMode('reset')">Forgot password?</span>`,
      signup:'',
      reset:`<span class="text-link" onclick="MyTrip.authMode('signin')">Back to sign in</span>`,
      newpassword:''
    }[mode];
    return `<div class="trip-shell"><div class="join-stage"><div class="join-card">
      <span class="back-link" onclick="goToHero()">← Handbook</span>
      ${mode === 'signin' || mode === 'signup' ? `<div class="auth-switch" role="tablist" aria-label="Sign in or create an account">
        <button type="button" role="tab" aria-selected="${mode === 'signin'}" class="${mode === 'signin' ? 'on' : ''}" onclick="MyTrip.authMode('signin')">Sign in</button>
        <button type="button" role="tab" aria-selected="${mode === 'signup'}" class="${mode === 'signup' ? 'on' : ''}" onclick="MyTrip.authMode('signup')">Create account</button>
      </div>` : '<div class="eyebrow">Handbook</div>'}
      <h1 class="question">${title}</h1>
      <p class="subtext">${sub}</p>
      ${s.notice ? `<div class="trip-notice" role="status">${s.notice}</div>` : ''}
      <form onsubmit="event.preventDefault(); MyTrip.authSubmit();" novalidate>
        ${askEmail ? `<label class="plan-label" for="authEmail">Email</label>
        <input id="authEmail" class="search-box" type="email" autocomplete="email" autocapitalize="off" spellcheck="false" value="${esc(s.email)}">` : ''}
        ${askPassword ? `<label class="plan-label" for="authPassword">${mode === 'signin' ? 'Password' : 'New password'}</label>
        <input id="authPassword" class="search-box" type="password" autocomplete="${mode === 'signin' ? 'current-password' : 'new-password'}">` : ''}
        ${s.error ? `<p class="form-error" role="alert">${esc(s.error)}</p>` : ''}
        <button class="btn" type="submit"${s.busy ? ' disabled' : ''}>${s.busy ? 'One moment…' : button}</button>
      </form>
      ${links ? `<p class="fine-print">${links}</p>` : ''}
    </div></div></div>`;
  }

  function demoBar(){
    if(!TripData.isDemo) return '';
    return `<div class="trip-demo-bar"><span><strong>Demo.</strong> Made-up people. Nothing you type leaves this browser.</span>
      <span class="text-link" onclick="MyTrip.resetDemo()">Reset demo</span></div>`;
  }

  // Step 1: the code.
  function codeHtml(){
    return `<div class="trip-shell">${demoBar()}
      <div class="join-stage">
        <div class="join-card">
          <span class="back-link" onclick="goToHero()">← Handbook</span>
          <div class="eyebrow">Accepted to an expedition?</div>
          <h1 class="question">Enter your trip code.</h1>
          <p class="subtext">Your Venture Fellows send it after you're accepted.</p>
          <label class="plan-label" for="tripCode">Trip code</label>
          <input id="tripCode" class="search-box code-input" autocomplete="off" autocapitalize="characters" spellcheck="false"
            value="${esc(s.pendingCode || '')}" onkeydown="if(event.key==='Enter') MyTrip.join()">
          ${s.error ? `<p class="form-error" role="alert">${esc(s.error)}</p>` : ''}
          <button class="btn" onclick="MyTrip.join()">Continue</button>
          ${TripData.isDemo ? `<p class="fine-print">Try <strong>PATAGONIA</strong> to join as a participant, or <strong>PATAGONIA-STAFF</strong> as a Venture Fellow or guide.</p>
          <div class="demo-people"><div class="plan-label">Or look around as someone already on the trip</div>
            ${DEMO_PEOPLE.map(p => `<button class="option-btn small" onclick="MyTrip.demoAs('${p.id}')">${esc(p.name)}<span class="opt-sub">${esc(ROLE_LABEL[p.role])}</span></button>`).join('')}
          </div>` : ''}
          ${s.admin ? `<p class="fine-print">Super admin? <span class="text-link" onclick="MyTrip.openAdmin()">Manage trips</span></p>` : ''}
          ${s.user ? `<p class="fine-print">Signed in as ${esc(s.user.email)}. <span class="text-link" onclick="MyTrip.signOut()">Sign out</span></p>` : ''}
        </div>
      </div></div>`;
  }

  // Step 2: who you are.
  function profileHtml(){
    const exp = expedition();
    const photo = photoFor(exp);
    const staff = s.role === 'staff';
    return `<div class="trip-shell">${demoBar()}
      <div class="join-stage photo" ${photo ? `style="background-image:url('${cssUrl(photo.file)}')"` : ''}>
        <div class="join-card">
          <span class="back-link" onclick="MyTrip.startOver()">← Different code</span>
          <div class="eyebrow">${staff ? 'Joining as staff' : "You're in"}</div>
          <h1 class="question">${esc(exp.name)}</h1>
          <p class="subtext">${esc([exp.location, exp.when].filter(Boolean).join(' · '))}</p>
          <label class="plan-label" for="tripName">Your name, as your crew will see it</label>
          <input id="tripName" class="search-box" maxlength="40" autocomplete="name" placeholder="${staff ? 'Alex Park' : 'Alex P.'}">
          <label class="plan-label" for="tripAbout">About you <span class="optional">(optional)</span></label>
          <input id="tripAbout" class="search-box" maxlength="80" placeholder="${staff ? "WG'27 · led this trip last year" : "C'28 · first big trek"}">
          ${staff ? `
          <label class="plan-label" for="tripRole">Your role</label>
          <select id="tripRole" class="owned-select full"><option value="vf">Venture Fellow</option><option value="guide">Guide</option></select>
          ${sectionOn('oneOnOne') ? `<label class="plan-label" for="tripBooking">1-1 booking link <span class="optional">(optional, Calendly or Google)</span></label>
          <input id="tripBooking" class="search-box" type="url" maxlength="300" placeholder="https://calendly.com/your-name">` : ''}` : ''}
          ${s.error ? `<p class="form-error" role="alert">${esc(s.error)}</p>` : ''}
          <button class="btn" onclick="MyTrip.createProfile()">Join trip</button>
        </div>
        ${photo ? creditHtml(photo) : ''}
      </div></div>`;
  }

  function creditHtml(photo){
    if(photo.own) return photo.credit ? `<span class="photo-credit">${esc(/^photo/i.test(photo.credit) ? photo.credit : 'Photo: ' + photo.credit)}</span>` : '';
    return `<a class="photo-credit" href="${esc(photo.page)}" target="_blank" rel="noopener">Photo: ${esc(photo.credit)}, ${esc(photo.license)}</a>`;
  }
  // For a background-image url('…') inside an HTML attribute.
  const cssUrl = url => esc(String(url).replace(/['"\\()\s]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase()));

  // Step 3: the trip itself.
  function shellHtml(){
    const exp = expedition();
    const photo = photoFor(exp);
    const big = s.view === 'home';
    const staff = isStaff(s.me);
    const tabs = [['home', 'Home'], ['info', 'Trip info'], ['gear', staff ? 'Gear check' : 'My gear'], ['travel', 'Travel'],
      ['crew', 'Crew'], ['messages', 'Messages'], ['oneonone', '1-1']].filter(([key]) => viewOn(key));
    let countdown = '';
    if(big && s.trip.starts){
      const d = daysUntil(s.trip.starts);
      const ended = exp.endsBy && exp.endsBy < todayIso();
      countdown = d > 1 ? `<strong>${d}</strong> days to go` : d === 1 ? 'Starts tomorrow' : d === 0 ? 'Starts today' : ended ? 'Welcome back' : 'On expedition';
    }
    const needsLook = staff ? participants().filter(m => reviewState(m).key !== 'ok' && Object.keys(m.gear || {}).length).length : 0;
    const waiting = staff ? participants().filter(m => awaitingReply(m.id)).length : 0;
    const badge = { gear:needsLook, messages:waiting + unreadBoard() };
    const crowded = !s.preview && (s.admin || s.myTrips.length > 1);  // phones: room for the buttons
    const navButtons = s.preview
      ? `<button class="trip-signout" onclick="MyTrip.exitPreview()">Exit preview</button>`
      : `${s.admin ? `<button class="trip-signout" onclick="MyTrip.openPreview()" aria-label="View as participant"><span class="hide-sm">View as participant</span><span class="show-sm">Preview</span></button>` : ''}
            ${s.myTrips.length > 1 ? `<button class="trip-signout" onclick="MyTrip.openTrips()">Switch<span class="hide-sm"> trip</span></button>` : ''}
            ${s.admin ? `<button class="trip-signout" onclick="MyTrip.openAdmin()">Admin</button>` : ''}
            <button class="trip-signout" onclick="MyTrip.signOut()">Sign out</button>`;
    return `<div class="trip-shell${s.preview ? ' previewing' : ''}">${demoBar()}${previewBarHtml()}
      <header class="trip-hero${big ? ' big' : ''}${crowded ? ' crowded' : ''}" ${photo ? `style="background-image:url('${cssUrl(photo.file)}')"` : ''}>
        <div class="trip-hero-overlay"></div>
        <nav class="trip-nav">
          ${s.view === 'home' || s.preview ? `<span class="trip-nav-link" onclick="goToHero()">← Handbook</span>`
            : `<span class="trip-nav-link" onclick="MyTrip.go('home')">← Trip home</span>`}
          <span class="trip-nav-right">
            <span class="trip-nav-who">${esc(s.me.name)}<span class="hide-sm"> · ${esc(ROLE_LABEL[s.me.role])}</span></span>
            ${navButtons}
          </span>
        </nav>
        <div class="trip-hero-content">
          <div class="trip-eyebrow">${s.me.role === 'admin' ? "You're here as WLV admin" : staff ? "Expedition you're leading" : 'Your expedition'}</div>
          <h1>${esc(exp.name)}</h1>
          <p>${esc([exp.location, exp.when].filter(Boolean).join(' · '))}</p>
          ${countdown ? `<div class="trip-countdown">${countdown}</div>` : ''}
        </div>
        ${photo ? creditHtml(photo) : ''}
      </header>
      <nav class="trip-tabs" aria-label="Trip sections">
        ${tabs.map(([key, label]) => `<button class="trip-tab${s.view === key ? ' active' : ''}"${s.view === key ? ' aria-current="page"' : ''} onclick="MyTrip.go('${key}')">${label}${badge[key] ? ` <span class="tab-badge" aria-label="${badge[key]} need attention">${badge[key]}</span>` : ''}</button>`).join('')}
      </nav>
      <main class="trip-inner">
        ${s.notice ? `<div class="trip-notice" role="status">${s.notice}</div>` : ''}
        ${s.previewPick && !s.preview ? previewPickHtml() : ''}
        ${viewHtml(staff)}
      </main></div>`;
  }
  // Shown across the top while a super admin views the trip as a participant.
  function previewBarHtml(){
    if(!s.preview) return '';
    const who = s.preview.asId === NEWCOMER ? 'someone who just joined' : esc(s.me.name);
    return `<div class="preview-bar" role="status">
      <span><strong>Viewing as ${who}</strong>, a participant. Read-only: you see what they see, and nothing can be changed.</span>
      <button class="btn small" onclick="MyTrip.exitPreview()">Exit preview</button></div>`;
  }
  // Pick whose view to see.
  function previewPickHtml(){
    const people = participants().slice().sort((a, b) => a.name.localeCompare(b.name));
    return `<div class="edit-card preview-pick">
      <div class="person-name">View this trip as a participant</div>
      <p class="fine-print">See exactly what they see: their gear, staff check, 1-1, private messages, and the flights shared with them. It's read-only, and they won't know.</p>
      <button class="member-head trip-pick" onclick="MyTrip.previewAs('${NEWCOMER}')">
        <span class="person-body"><span class="person-name">Someone who just joined</span>
        <span class="person-sub">No gear, flights, or messages yet</span></span><span class="task-go" aria-hidden="true">›</span></button>
      ${people.map(m => `<button class="member-head trip-pick" onclick="MyTrip.previewAs('${esc(m.id)}')">
        <span class="avatar" aria-hidden="true">${esc(initials(m.name))}</span>
        <span class="person-body"><span class="person-name">${esc(m.name)}</span>
        <span class="person-sub">${esc(reviewState(m).label)}${m.oneOnOne ? ' · 1-1 booked' : ''}</span></span>
        <span class="task-go" aria-hidden="true">›</span></button>`).join('')}
      ${people.length ? '' : `<p class="fine-print">No participants have joined yet.</p>`}
      <div class="button-row"><button class="btn secondary small" onclick="MyTrip.closePreviewPick()">Cancel</button></div>
    </div>`;
  }
  function openPreview(){
    if(!s.admin || !s.me) return;
    s.previewPick = true; s.notice = ''; s.error = '';
    render();
    const el = document.querySelector('.preview-pick');
    if(el) el.scrollIntoView({ block:'start' });
  }
  function closePreviewPick(){ s.previewPick = false; render(); }
  async function previewAs(memberId){
    if(!s.admin || !s.me || s.preview) return;
    s.preview = { realId:s.me.id, asId:memberId };
    s.previewPick = false; s.notice = ''; s.error = '';
    s.editing = false; s.travelEdit = false; s.infoEdit = false; s.editMsg = null; s.manage = null;
    s.open = null; s.thread = null; s.msgTab = 'board'; s.view = 'home';
    await refresh();
    render();
    window.scrollTo({ top:0 });
  }
  async function exitPreview(){
    if(!s.preview) return;
    const realId = s.preview.realId;
    s.preview = null; s.notice = ''; s.error = ''; s.thread = null; s.msgTab = 'board';
    s.travelEdit = false; s.open = null;
    await refresh(realId);
    render();
    window.scrollTo({ top:0 });
  }
  function viewHtml(staff){
    if(!viewOn(s.view)) s.view = 'home';  // its section was turned off
    if(!expeditionList && !expeditionLoadFailed && s.view === 'gear') return `<p class="subtext">Loading…</p>`;
    switch(s.view){
      case 'gear': return staff ? staffGearHtml() : myGearHtml();
      case 'info': return infoHtml(staff);
      case 'travel': return travelHtml(staff);
      case 'crew': return crewHtml();
      case 'messages': return messagesHtml(staff);
      case 'oneonone': return staff ? staffOneOnOneHtml() : oneOnOneHtml();
      default: return staff ? staffHomeHtml() : homeHtml();
    }
  }

  // ---------- Home ----------
  function task(done, title, sub, view){
    return `<div class="task-card" onclick="MyTrip.go('${view}')">
      <span class="task-icon${done ? ' done' : ''}" aria-hidden="true">${done ? '✓' : ''}</span>
      <div class="task-body"><div class="task-title">${title}</div><div class="task-sub">${sub}</div></div>
      <span class="task-go" aria-hidden="true">›</span></div>`;
  }
  function homeHtml(){
    const me = s.me;
    const check = gearCheck(me);
    const review = reviewState(me);
    const board = s.messages.filter(m => !m.thread);
    const latest = board[board.length - 1];
    let gearSub = 'Add what you own and we’ll check it.';
    if(check && !check.total) gearSub = 'See what to bring.';
    else if(check) gearSub = check.met === check.total ? `Everything meets ${listWord()}.` : `${check.met} of ${check.total} meet ${listWord()}.`;
    let reviewSub = 'Your staff will look once your gear is in.';
    if(review.key === 'ok') reviewSub = `Verified by ${esc(me.review.byName)}.`;
    else if(review.key === 'warn') reviewSub = `${esc(me.review.byName)} asked for changes.`;
    else if(review.key === 'changed') reviewSub = 'You changed your gear. Staff will take another look.';
    const one = me.oneOnOne;
    const crew = s.members;
    return `<h2 class="trip-h2" tabindex="-1">Welcome, ${esc(me.name.split(' ')[0])}.</h2>
      <div class="section-label">Before you go</div>
      ${task(check && check.met === check.total, 'Get your gear ready', gearSub, 'gear')}
      ${task(review.key === 'ok', 'Gear check by staff', reviewSub, 'gear')}
      ${sectionOn('oneOnOne') ? task(!!one, 'Book your 1-1', one ? `With ${esc(one.withName)}, ${esc(stamp(one.when))}.` : 'Pick a time with a Venture Fellow.', 'oneonone') : ''}
      ${sectionOn('travel') ? flightTask(me) : ''}
      <div class="section-label">Trip board${unreadBoard() ? ` <span class="chip warn">${unreadBoard()} new</span>` : ''}</div>
      ${latest ? `<div class="task-card" onclick="MyTrip.go('messages')"><div class="task-body">
          <div class="task-sub">${esc(latest.authorName)} · ${esc(stamp(latest.at))}</div>
          <div class="msg-preview">${esc(latest.text)}</div></div><span class="task-go" aria-hidden="true">›</span></div>`
        : `<p class="fine-print">No posts yet. <span class="text-link" onclick="MyTrip.go('messages')">Say hi</span>.</p>`}
      <div class="section-label">Your crew</div>
      <div class="avatar-row" onclick="MyTrip.go('crew')">${crew.slice(0, 10).map(m => `<span class="avatar${isStaff(m) ? ' staff' : ''}" title="${esc(m.name)}">${esc(initials(m.name))}</span>`).join('')}
        <span class="avatar-count">${participants().length} participants · ${staffMembers().length} staff</span></div>
      ${deviceHtml()}`;
  }
  function staffHomeHtml(){
    const people = participants();
    const verified = people.filter(m => reviewState(m).key === 'ok').length;
    const look = people.filter(m => reviewState(m).key !== 'ok' && Object.keys(m.gear || {}).length);
    const booked = people.filter(m => m.oneOnOne).length;
    const waiting = people.filter(m => awaitingReply(m.id));
    const noGear = people.filter(m => !Object.keys(m.gear || {}).length);
    const noFlights = people.filter(m => !m.travel || legEmpty(m.travel.arrive));
    return `<h2 class="trip-h2" tabindex="-1">Welcome, ${esc(s.me.name.split(' ')[0])}.</h2>
      <div class="stat-grid">
        <div class="stat-tile" onclick="MyTrip.go('gear')"><div class="num">${verified}<span class="of"> / ${people.length}</span></div><div class="lbl">Gear verified</div></div>
        ${sectionOn('oneOnOne') ? `<div class="stat-tile" onclick="MyTrip.go('oneonone')"><div class="num">${booked}<span class="of"> / ${people.length}</span></div><div class="lbl">1-1s booked</div></div>` : ''}
      </div>
      ${look.length ? `<div class="section-label">Gear to check</div>` + look.map(m => personLine(m, chip(reviewState(m)), `MyTrip.openMember('${m.id}')`)).join('') : ''}
      ${waiting.length ? `<div class="section-label">Waiting for a reply</div>` + waiting.map(m => personLine(m, `<span class="chip wait">${esc(stamp(lastThreadMessage(m.id).at))}</span>`, `MyTrip.openThread('${m.id}')`)).join('') : ''}
      ${noGear.length ? `<div class="section-label">No gear added yet</div><p class="fine-print">${esc(noGear.map(m => m.name).join(', '))}</p>` : ''}
      ${noFlights.length && sectionOn('travel') ? `<div class="section-label">No flights added yet</div><p class="fine-print">${esc(noFlights.map(m => m.name).join(', '))}. <span class="text-link" onclick="MyTrip.go('travel')">See travel</span></p>` : ''}
      ${dashLinkHtml()}
      <div class="section-label">Invite your crew</div>
      <div class="code-box">
        <div><div class="code-label">Participant code</div><div class="code-value">${esc(s.trip.code)}</div></div>
        <button class="btn secondary small" onclick="MyTrip.copy('${esc(inviteLink(s.trip.code))}', 'Invite link copied.')">Copy invite link</button>
      </div>
      <div class="code-box">
        <div><div class="code-label">Staff code · staff only</div><div class="code-value">${esc(s.trip.staffCode)}</div></div>
      </div>
      ${deviceHtml()}`;
  }
  function personLine(m, right, onclick){
    return `<div class="person clickable" onclick="${onclick}">
      <span class="avatar${isStaff(m) ? ' staff' : ''}" aria-hidden="true">${esc(initials(m.name))}</span>
      <div class="person-body"><div class="person-name">${esc(m.name)}</div></div>${right}</div>`;
  }
  function deviceHtml(){
    if(s.preview) return '';
    if(!TripData.isDemo) return s.user ? `<p class="fine-print trip-device">Signed in as ${esc(s.user.email)}. Sign in with it on any device.</p>` : '';
    return `<details class="info trip-device"><summary>Using another device?</summary>
      <p>Open your personal link there. Keep it to yourself: it opens your profile.</p>
      <p><span class="text-link" onclick="MyTrip.copy('${esc(personalLink())}', 'Personal link copied.')">Copy my personal link</span></p></details>`;
  }

  // ---------- Gear (participant) ----------
  function myGearHtml(){
    const me = s.me;
    const check = gearCheck(me);
    const review = reviewState(me);
    const exp = expedition();
    let html = `<div class="eyebrow">GearWrangler</div><h2 class="trip-h2" tabindex="-1">My gear for this trip.</h2>` + crewNoteHtml(exp.gearNeeds);
    if(!check){
      return html + `<p class="subtext">Gear needs for this trip haven't been estimated yet.</p>`;
    }
    if(!check.total){
      return html + (packingItems().length ? packingListHtml(me, previewing() ? 'view' : 'edit')
        : `<p class="subtext">This trip doesn't need any of the gear the site checks.</p>`);
    }
    html += `<div class="readiness"><div class="readiness-num">${check.met} of ${check.total}</div>
      <div><strong>${check.met === check.total ? `Ready, by ${listWord()}` : `meet ${listWord()}`}</strong>${check.unknown ? `<div class="fine-print">${check.unknown} more for your staff to check.</div>` : ''}
      <div class="fine-print">${hasList() ? 'Planned for' : 'Estimated'} ${esc(conditionsText(exp.gearNeeds))}.</div></div></div>`;
    html += `<div class="review-card ${review.key}">
      <div class="review-head"><strong>Staff check</strong>${chip(review)}</div>
      ${me.review && me.review.note && review.key !== 'changed' ? `<p class="review-note">“${esc(me.review.note)}”<span class="review-by">${esc(me.review.byName)} · ${esc(stamp(me.review.at))}</span></p>` : ''}
      ${review.key === 'changed' ? `<p class="fine-print">You changed your gear after ${esc(me.review.byName)} checked it. They'll take another look.</p>` : ''}
      ${me.review && me.review.items ? (t => `<p class="fine-print">${t.fix ? `<strong>${t.fix} item${t.fix === 1 ? ' needs' : 's need'} a fix.</strong> See the notes below. ` : ''}Your staff have checked ${t.ok + t.fix} of ${t.total} items.</p>`)(itemTally(me)) : ''}
      ${review.key === 'wait' && !(me.review && me.review.items) ? `<p class="fine-print">Your Venture Fellows and guides can see this list and check each item.</p>` : ''}
    </div>`;
    const copyable = kitToCopy();
    if(copyable) html += `<div class="review-card"><p class="fine-print" style="margin-top:0;">You have ${copyable} item${copyable === 1 ? '' : 's'} in GearWrangler's My gear.</p>
      <button class="btn secondary small" onclick="MyTrip.copyKit()">Copy ${copyable === 1 ? 'it' : 'them'} to this trip</button></div>`;
    html += `<p class="fine-print">For each item: type its name${TripData.setGearPhoto ? ', add a photo of it and its tag' : ''}, or shop for one. Only you and your trip's staff see this list${TripData.setGearPhoto ? ' and the photos' : ''}.${hasList() ? '' : " Wharton's gear list is final."}</p>`;
    html += checkListHtml(check, me, previewing() ? 'view' : 'edit');
    return html + packingListHtml(me, previewing() ? 'view' : 'edit');
  }
  // The gear list's note for the crew, first thing on the gear pages.
  function crewNoteHtml(needs, staff){
    if(!needs || !String(needs.note || '').trim()) return '';
    return `<aside class="crew-note" role="note"><div class="crew-note-label">${staff ? 'Note for the crew · shown first on their gear page' : 'Read first · Note from your trip staff'}</div><p>${esc(needs.note)}</p></aside>`;
  }

  // ---------- Packing list: the gear list's other items ----------
  // The site doesn't check these. Participants say what they're bringing and can add a photo;
  // staff see it. A line reads "Name (amount): notes". Each item's key comes from its name, so
  // what people typed stays with the item when the notes change.
  function packingItems(){
    const exp = expedition();
    const lines = (exp && exp.gearNeeds && exp.gearNeeds.extras) || [];
    const seen = {};
    return lines.map(line => {
      const at = line.indexOf(': ');
      const name = (at > 0 ? line.slice(0, at) : line).trim();
      const notes = at > 0 ? line.slice(at + 2).trim() : '';
      let key = 'x-' + (name.replace(/\([^)]*\)/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36) || 'item');
      seen[key] = (seen[key] || 0) + 1;
      if(seen[key] > 1) key += '-' + seen[key];
      return { key, name, notes };
    });
  }
  const packedInfo = (m, key) => (m.gear || {})[key] || null;
  // Ticked off. (Items saved before the checkbox existed count as ticked if they have details.)
  const hasPacked = (m, key) => { const e = packedInfo(m, key); return !!(e && (e.got !== undefined ? e.got : e.name)); };
  function packingCount(m){
    const items = packingItems();
    return { done:items.filter(x => hasPacked(m, x.key)).length, total:items.length };
  }
  // mode: 'edit' (yours), or 'view' (staff, or a preview).
  function packingListHtml(member, mode){
    const items = packingItems();
    if(!items.length) return '';
    const edit = mode === 'edit';
    const c = packingCount(member);
    return `<div class="section-label">Packing list <span class="optional" id="packCount">· ${c.done} of ${c.total} checked off</span></div>
      ${edit ? `<p class="fine-print">Check off each item once you have it. The site doesn't rate these, but you can say what you're bringing${TripData.setGearPhoto ? ' or add a photo' : ''} for your staff.</p>` : ''}
      <ul class="check-list packing-list">` + items.map(x => {
        const info = packedInfo(member, x.key);
        const done = hasPacked(member, x.key);
        return `<li class="${done ? 'ok' : 'todo'}">
          ${edit ? `<input type="checkbox" class="pack-check" id="pk-${x.key}"${done ? ' checked' : ''} onchange="MyTrip.togglePacked('${x.key}', this.checked)">`
            : `<span class="check-mark" aria-hidden="true">${done ? '✓' : ''}</span>`}
          <div class="check-body"><div class="check-name">${edit ? `<label for="pk-${x.key}">${esc(x.name)}</label>` : esc(x.name)}</div>
          ${x.notes ? `<div class="check-cat packing-notes">${esc(x.notes)}</div>` : ''}
          ${info && info.name ? `<div class="packed-text">${edit ? 'You’re bringing' : 'Bringing'}: ${esc(info.name)}</div>` : ''}
          ${itemReviewHtml(member, x.key, mode === 'staff')}
          ${edit && s.gearEdit === x.key ? `<div class="trip-gear-editor">
              <label class="plan-label" for="pkText">What you're bringing <span class="optional">(brand, model, or a note)</span></label>
              <input type="text" class="search-box" id="pkText" maxlength="120" autocomplete="off" value="${esc((info && info.name) || '')}">
              <p class="form-error" id="tgError" role="alert"></p>
              <div class="button-row"><button class="btn small" onclick="MyTrip.savePacked('${x.key}')">Save</button>
              <button class="btn secondary small" onclick="MyTrip.editTripGear(null)">Cancel</button></div></div>`
            : ''}
          <div class="packing-actions">${edit && s.gearEdit !== x.key ? `<div class="gear-actions"><button class="btn secondary small" onclick="MyTrip.editTripGear('${x.key}')">${info && info.name ? 'Change' : 'Add details'}</button>
              ${info && info.name ? `<button class="link-btn-plain" onclick="MyTrip.removePacked('${x.key}')">Remove</button>` : ''}</div>` : ''}
          ${gearPhotosHtml(member, x.key, mode)}</div></div>
          ${edit ? '' : `<span class="sr-only">${done ? 'Checked off' : 'Not checked off'}</span>`}
        </li>`;
      }).join('') + `</ul>`;
  }
  // Saves right away, one save at a time, so quick clicks all land.
  let packSaves = Promise.resolve();
  function togglePacked(key, got){
    if(!s.me) return;
    const gear = JSON.parse(JSON.stringify(s.me.gear || {}));
    const e = gear[key] || { extra:true };
    e.got = !!got;
    if(!e.got && !e.name) delete gear[key]; else gear[key] = e;
    s.me.gear = gear; s.me.gearUpdatedAt = new Date().toISOString();
    const c = packingCount(s.me);
    const count = document.getElementById('packCount');
    if(count) count.textContent = `· ${c.done} of ${c.total} checked off`;
    const box = document.getElementById('pk-' + key);
    if(box && box.closest('li')) box.closest('li').className = got ? 'ok' : 'todo';
    const member = s.me;
    packSaves = packSaves.then(() => TripData.saveMember(s.trip.id, member)).catch(async err => {
      console.error(err);
      s.notice = esc(friendly(err));
      await refresh().catch(() => {});
      render();
    });
    return packSaves;
  }
  function savePacked(key){
    const item = packingItems().find(x => x.key === key);
    const text = val('pkText').replace(/\s+/g, ' ').slice(0, 120);
    if(!item) return;
    if(!text){
      document.getElementById('tgError').textContent = 'Type what you’re bringing first.';
      document.getElementById('pkText').focus();
      return;
    }
    return saveTripGear(key, { name:text, extra:true, got:true }, `Saved and checked off: ${esc(item.name)}.`);
  }
  async function removePacked(key){
    const item = packingItems().find(x => x.key === key);
    if(!item || !confirm(`Remove what you typed for ${item.name}?`)) return;
    return saveTripGear(key, hasPacked(s.me, key) ? { extra:true, got:true } : null, `Removed what you typed for ${esc(item.name)}.`);
  }

  // ---------- Gear check (staff) ----------
  function staffGearHtml(){
    const people = participants();
    // Needs attention first; people with nothing added yet go last.
    const order = m => !Object.keys(m.gear || {}).length ? 4 : { warn:0, changed:1, wait:2, ok:3 }[reviewState(m).key];
    const sorted = people.slice().sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
    let html = `<h2 class="trip-h2" tabindex="-1">Gear check.</h2>
      <p class="subtext">The site checks each list against ${listWord()}. You make the call.</p>` + crewNoteHtml(expedition().gearNeeds, true);
    if(!people.length) return html + `<p class="exp-empty">No participants yet. Share the participant code from Home.</p>`;
    html += rentalsHtml(people);
    html += sorted.map(m => {
      const check = gearCheck(m);
      const state = reviewState(m);
      const added = Object.keys(m.gear || {}).length;
      const isOpen = s.open === m.id;
      const photos = photoCount(m);
      const packing = packingCount(m);
      const summary = (!added ? 'No gear added yet' : check && check.total ? `Site check: ${check.met} of ${check.total} meet the need` : `${added} items`)
        + (RENTABLE.filter(c => isRental(m, c)).length ? ` · renting ${RENTABLE.filter(c => isRental(m, c)).length}` : '')
        + (packing.total && added ? ` · packed ${packing.done} of ${packing.total}` : '')
        + (photos ? ` · ${photos} photo${photos === 1 ? '' : 's'}` : '');
      let body = '';
      if(isOpen){
        body = `<div class="member-detail">
          <p class="fine-print">Check each item: <strong>OK</strong>, or <strong>Needs a fix</strong> with a note they'll see.</p>
          ${check && check.total ? checkListHtml(check, m, 'staff') : ''}
          ${packingListHtml(m, 'staff')}
          <div class="review-tally"><strong>Your check:</strong> ${esc(tallyText(itemTally(m)) || 'nothing to check yet')}</div>
          ${m.gearUpdatedAt ? `<p class="fine-print">${esc(m.name)} last changed their gear ${esc(stamp(m.gearUpdatedAt))}.</p>` : ''}
          ${m.review && !m.review.items ? `<p class="fine-print">Earlier check: ${esc(m.review.status === 'verified' ? 'verified' : 'changes requested')} by ${esc(m.review.byName)}, ${esc(stamp(m.review.at))}.</p>` : ''}
          <label class="plan-label" for="note-${m.id}">Note to ${esc(m.name)} <span class="optional">(optional, about their whole list)</span></label>
          <textarea id="note-${m.id}" class="trip-textarea" maxlength="500" placeholder="Looks great. Borrow a puffy from the gear closet if you need one.">${esc((m.review && m.review.note) || '')}</textarea>
          <div class="button-row">
            <button class="btn small" onclick="MyTrip.markAllOk('${m.id}')">Mark everything OK</button>
            <button class="btn secondary small" onclick="MyTrip.saveReviewNote('${m.id}')">Save note</button>
          </div></div>`;
      }
      return `<div class="member-card${isOpen ? ' open' : ''}">
        <button class="member-head" aria-expanded="${isOpen}" onclick="MyTrip.toggle('${m.id}')">
          <span class="avatar" aria-hidden="true">${esc(initials(m.name))}</span>
          <span class="person-body"><span class="person-name">${esc(m.name)}</span><span class="person-sub">${esc(summary)}</span></span>
          ${chip(state)}
        </button>${body}</div>`;
    }).join('');
    return html;
  }

  // ---------- Crew ----------
  function crewHtml(){
    const me = s.me;
    const person = m => `<div class="person">
      <span class="avatar${isStaff(m) ? ' staff' : ''}" aria-hidden="true">${esc(initials(m.name))}</span>
      <div class="person-body"><div class="person-name">${esc(m.name)}${m.id === me.id ? ' <span class="you">(you)</span>' : ''}</div>
      <div class="person-sub">${esc([isStaff(m) ? ROLE_LABEL[m.role] : '', m.about].filter(Boolean).join(' · '))}</div></div>
      ${canManage(m) && s.manage !== m.id ? `<button class="btn secondary small" onclick="MyTrip.openManage('${esc(m.id)}')" aria-label="Manage ${esc(m.name)}">Manage</button>` : ''}</div>
      ${s.manage === m.id && canManage(m) ? manageCardHtml(m) : ''}`;
    let html = `<h2 class="trip-h2" tabindex="-1">Your crew.</h2>`;
    if(s.editing) html += profileFormHtml();
    else html += `<p class="subtext"><span class="text-link" onclick="MyTrip.editProfile()">Edit my profile</span></p>`;
    html += `<div class="section-label">Staff</div>` + (staffMembers().map(person).join('') || `<p class="fine-print">No staff yet.</p>`);
    html += `<div class="section-label">Participants · ${participants().length}</div>` + (participants().map(person).join('') || `<p class="fine-print">No participants yet.</p>`);
    html += `<p class="fine-print" style="margin-top:18px;">Everyone with your trip's code sees this list.</p>`;
    return html;
  }
  // Fix someone's name or role, or take them off the trip.
  function manageCardHtml(m){
    const roles = ['participant', 'vf', 'guide'];
    return `<div class="edit-card manage-card">
      <label class="plan-label" for="mgName">Name</label>
      <input id="mgName" class="search-box" maxlength="40" value="${esc(m.name)}">
      <label class="plan-label" for="mgAbout">About <span class="optional">(optional)</span></label>
      <input id="mgAbout" class="search-box" maxlength="80" value="${esc(m.about || '')}">
      ${m.role === 'admin' ? `<p class="fine-print">WLV admins keep their role.</p>` : `<label class="plan-label" for="mgRole">Role</label>
      <select id="mgRole" class="owned-select full">${roles.map(r => `<option value="${r}"${m.role === r ? ' selected' : ''}>${ROLE_LABEL[r]}</option>`).join('')}</select>`}
      ${s.error ? `<p class="form-error" role="alert">${esc(s.error)}</p>` : ''}
      <div class="button-row"><button class="btn small" onclick="MyTrip.saveManage('${esc(m.id)}')">Save</button>
      <button class="btn secondary small" onclick="MyTrip.cancelManage()">Cancel</button></div>
      <div class="danger-zone">
        <button class="btn secondary small danger" onclick="MyTrip.manageRemove('${esc(m.id)}')">Remove from trip</button>
        <p class="fine-print">Deletes their gear list, flights, 1-1, and private messages. Their trip board posts stay. They can rejoin with the code, starting fresh.</p>
      </div></div>`;
  }
  function profileFormHtml(){
    const me = s.me;
    const staff = isStaff(me);
    return `<div class="edit-card">
      <label class="plan-label" for="editName">Name</label>
      <input id="editName" class="search-box" maxlength="40" value="${esc(me.name)}">
      <label class="plan-label" for="editAbout">About you <span class="optional">(optional)</span></label>
      <input id="editAbout" class="search-box" maxlength="80" value="${esc(me.about || '')}">
      ${staff && me.role !== 'admin' ? `<label class="plan-label" for="editRole">Role</label>
      <select id="editRole" class="owned-select full">${['vf', 'guide'].map(r => `<option value="${r}"${me.role === r ? ' selected' : ''}>${ROLE_LABEL[r]}</option>`).join('')}</select>` : ''}
      ${s.error ? `<p class="form-error" role="alert">${esc(s.error)}</p>` : ''}
      <div class="button-row"><button class="btn small" onclick="MyTrip.saveProfile()">Save</button>
      <button class="btn secondary small" onclick="MyTrip.cancelEdit()">Cancel</button></div></div>`;
  }

  // ---------- Messages ----------
  function messageHtml(m){
    const staff = m.authorRole && m.authorRole !== 'participant';
    const mine = isMine(m);
    const anon = !!m.anonymous;
    // Who wrote an anonymous post: super admins only, and never in a preview.
    const who = anon && m.realName && !previewing() ? `<span class="chip anon-who" title="Only super admins see this">Admins only: ${esc(m.realName)}</span>` : '';
    const canDelete = mine || canManageRole(m.authorRole);
    const editing = mine && s.editMsg === m.id;
    const body = editing
      ? `<label class="sr-only" for="editMsgText">Edit message</label>
        <textarea id="editMsgText" class="trip-textarea" maxlength="2000">${esc(m.text)}</textarea>
        <div class="button-row"><button class="btn small" onclick="MyTrip.saveMessage('${esc(m.id)}')">Save</button>
        <button class="btn secondary small" onclick="MyTrip.editMessage(null)">Cancel</button></div>`
      : `<div class="msg-text">${esc(m.text)}</div>
        ${canDelete ? `<div class="msg-actions">${mine ? `<button class="link-btn-plain" onclick="MyTrip.editMessage('${esc(m.id)}')">Edit</button>` : ''}
          <button class="link-btn-plain" onclick="MyTrip.deleteMessage('${esc(m.id)}')">Delete</button></div>` : ''}`;
    return `<div class="msg${anon ? ' anon' : ''}">
      <span class="avatar small${staff ? ' staff' : ''}${anon ? ' anon' : ''}" aria-hidden="true">${anon ? '?' : esc(initials(m.authorName))}</span>
      <div class="msg-body"><div class="msg-head"><strong>${anon ? 'Anonymous' : esc(m.authorName)}</strong>${staff ? ` <span class="chip wait">${esc(ROLE_LABEL[m.authorRole])}</span>` : ''}${anon && mine ? ` <span class="chip wait">You</span>` : ''}${who ? ' ' + who : ''} <span class="msg-time">${esc(stamp(m.at))}${m.editedAt ? ' · edited' : ''}</span></div>
      ${body}</div></div>`;
  }
  function composerHtml(id, placeholder, action, extra){
    return `<div class="composer">
      <label class="sr-only" for="${id}">Message</label>
      <textarea id="${id}" class="trip-textarea" maxlength="2000" placeholder="${esc(placeholder)}"></textarea>
      ${extra || ''}
      <button class="btn small" onclick="${action}">Send</button></div>`;
  }
  function messagesHtml(staff){
    const tabs = [['board', 'Trip board'], ['private', staff ? 'Private' : 'Ask staff']];
    let html = `<h2 class="trip-h2" tabindex="-1">Messages.</h2>
      <div class="segmented msg-tabs" role="group" aria-label="Message type">` +
      tabs.map(([key, label]) => `<button class="seg-btn${s.msgTab === key ? ' selected' : ''}" aria-pressed="${s.msgTab === key}" onclick="MyTrip.msgTab('${key}')">${label}</button>`).join('') + `</div>`;
    if(s.msgTab === 'board'){
      const board = s.messages.filter(m => !m.thread);
      html += `<p class="fine-print">Everyone on the trip sees these.</p>`;
      if(TripData.setBoardEmails && !previewing()) html += `<label class="rent-toggle board-emails"><input type="checkbox"${s.me.boardEmails !== false ? ' checked' : ''} onchange="MyTrip.setBoardEmails(this.checked)"> Email me when someone posts here</label>`;
      html += board.length ? board.map(messageHtml).join('') : `<p class="exp-empty">No posts yet.</p>`;
      const anon = s.me.role === 'participant' ? `<label class="rent-toggle anon-toggle"><input type="checkbox" id="boardAnon"> Post anonymously</label>
        <p class="fine-print anon-help">Your name is hidden from everyone on the trip, staff included. WLV's super admins can still see who posted.</p>` : '';
      return html + composerHtml('boardText', 'Write to the whole trip…', "MyTrip.post('board')", anon);
    }
    if(!staff){
      const thread = s.messages.filter(m => m.thread === s.me.id);
      html += `<p class="fine-print">Only you and your trip's staff see these.</p>`;
      html += thread.length ? thread.map(messageHtml).join('') : `<p class="exp-empty">Questions about gear, health, or anything else? Ask here.</p>`;
      return html + composerHtml('privateText', 'Ask your Venture Fellows and guides…', "MyTrip.post('private')");
    }
    // Staff: pick a participant's thread.
    if(s.thread){
      const who = s.members.find(m => m.id === s.thread);
      const thread = s.messages.filter(m => m.thread === s.thread);
      html += `<span class="back-link" onclick="MyTrip.openThread(null)">← All private messages</span>
        <p class="fine-print">Private with ${esc(who ? who.name : 'a participant')}. All staff on this trip see it.</p>`;
      html += thread.length ? thread.map(messageHtml).join('') : `<p class="exp-empty">No messages yet.</p>`;
      return html + composerHtml('privateText', `Write to ${who ? who.name : 'them'}…`, "MyTrip.post('private')");
    }
    const people = participants().map(m => ({ m, last:lastThreadMessage(m.id) }))
      .sort((a, b) => (b.last ? b.last.at : '').localeCompare(a.last ? a.last.at : ''));
    html += `<p class="fine-print">One private conversation per participant. All staff on this trip see them.</p>`;
    html += people.map(({ m, last }) => personLine(m,
      last ? (last.authorRole === 'participant' ? `<span class="chip warn">Needs reply</span>` : `<span class="chip wait">${esc(stamp(last.at))}</span>`) : `<span class="chip wait">Start</span>`,
      `MyTrip.openThread('${m.id}')`)).join('');
    return html;
  }

  // ---------- Trip info ----------
  const RAIN_TEXT = { casual:'Some rain possible', regular:'Expect steady rain', sustained:'Rain most days' };
  const TERRAIN_TEXT = { light:'Maintained trails', backpacking:'Backpacking trails', offtrail:'Rough and off-trail' };
  const INFO_FIELDS = [
    ['meetPlace', 'Where to meet', 'Puerto Montt airport, outside arrivals', 200],
    ['meetTime', 'When to be there', 'Dec 28 by 11:00 AM', 100],
    ['airport', 'Fly into', 'Puerto Montt (PMC)', 120],
    ['departAfter', 'Book flights home after', 'Jan 5 after 4:00 PM', 100]
  ];
  function isoDay(iso){ const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); }
  function tripEnd(exp){ return (s.trip.fallback && s.trip.fallback.endsBy) || exp.endsBy || null; }
  function datesText(exp){
    const end = tripEnd(exp);
    return s.trip.starts ? dayText(s.trip.starts) + (end ? ' – ' + dayText(end) : '') : (exp.when || '');
  }
  function lengthText(exp){
    const end = tripEnd(exp);
    if(s.trip.starts && end){
      const days = Math.round((isoDay(end) - isoDay(s.trip.starts)) / 86400000) + 1;
      if(days >= 1) return `${days} day${days === 1 ? '' : 's'}, ${days - 1} night${days - 1 === 1 ? '' : 's'}`;
    }
    const nights = exp.gearNeeds && exp.gearNeeds.tripLengthNights;
    return nights ? `${nights} nights` : '';
  }
  function factRows(rows){
    return `<dl class="facts">` + rows.filter(r => r[1]).map(([label, value]) =>
      `<div class="fact"><dt>${esc(label)}</dt><dd>${value}</dd></div>`).join('') + `</dl>`;
  }
  function infoHtml(staff){
    const exp = expedition();
    const needs = exp.gearNeeds || {};
    const cost = exp.cost == null ? '' : exp.cost === 0 ? 'Free' : '$' + Number(exp.cost).toLocaleString('en-US');
    const url = exp.url ? safeUrl(exp.url) : null;
    const traits = (exp.traits || []).map(k => TRIP_TRAITS[k]).filter(Boolean);
    let html = `<h2 class="trip-h2" tabindex="-1">Trip info.</h2>`;
    html += factRows([
      ['Dates', esc(datesText(exp))],
      ['Length', esc(lengthText(exp))],
      ['Where', esc(exp.location || '')],
      ['Activities', esc((exp.focus || []).join(', '))],
      ['Setting', esc((exp.settings || []).map(k => TRIP_SETTINGS[k]).filter(Boolean).join(', '))],
      ['Coldest night', needs.coldestTempF != null ? `About ${esc(needs.coldestTempF)}°F` : ''],
      ['Rain', esc(RAIN_TEXT[needs.rainLikelihood] || '')],
      ['Terrain', esc(TERRAIN_TEXT[needs.terrain] || '')],
      ['Expect', esc(traits.join(', '))],
      ['Cost', esc(cost)],
      ['Program page', url ? `<a class="text-link" href="${esc(url)}" target="_blank" rel="noopener">Wharton's page ↗</a>` : '']
    ]);
    if(hasList()) html += `<p class="fine-print">Weather and terrain are from this trip's gear list.</p>`;
    else if(needs.coldestTempF != null || needs.rainLikelihood) html += `<p class="fine-print">Weather and terrain are our estimates. Your staff and Wharton have the final word.</p>`;

    const info = s.trip.info;
    html += `<div class="section-label">From your staff</div>`;
    if(staff && s.infoEdit){
      html += `<div class="edit-card">` + INFO_FIELDS.map(([key, label, ph, max]) =>
          `<label class="plan-label" for="info-${key}">${esc(label)}</label>
          <input id="info-${key}" class="search-box" maxlength="${max}" placeholder="${esc(ph)}" value="${esc((info && info[key]) || '')}">`).join('') +
        `<label class="plan-label" for="info-notes">Notes for the crew</label>
        <textarea id="info-notes" class="trip-textarea" maxlength="2000" placeholder="Transfers, what to bring on day one, visas…">${esc((info && info.notes) || '')}</textarea>
        <p class="fine-print">Everyone on this trip sees this.</p>
        ${s.error ? `<p class="form-error" role="alert">${esc(s.error)}</p>` : ''}
        <div class="button-row"><button class="btn small" onclick="MyTrip.saveInfo()">Save</button>
        <button class="btn secondary small" onclick="MyTrip.cancelInfo()">Cancel</button></div></div>`;
      return html;
    }
    if(info){
      html += factRows(INFO_FIELDS.map(([key, label]) => [label, esc(info[key] || '')]));
      if(info.notes) html += `<p class="info-notes">${esc(info.notes)}</p>`;
      html += `<p class="fine-print">Updated by ${esc(info.byName || 'staff')}${info.at ? ', ' + esc(stamp(info.at)) : ''}.</p>`;
    } else {
      html += `<p class="fine-print">${staff ? 'Add where and when to meet, the airport to fly into, and anything else your crew should know.'
        : 'Your staff will add where and when to meet, and which airport to fly into.'}</p>`;
    }
    if(staff) html += `<button class="btn secondary small" style="margin-top:12px;" onclick="MyTrip.editInfo()">${info ? 'Edit' : 'Add details'}</button>`;
    if(canSetSections()) html += `<div class="section-label">Sections for this trip</div>` + sectionsFormHtml(s.trip, 'MyTrip.saveSections()');
    return html;
  }
  // Turn 1-1s and Travel on or off. trip: the trip being changed; save: what the Save button runs.
  function sectionsFormHtml(trip, save){
    return `<div class="edit-card sections-card">
      ${SECTIONS.map(([key, label, sub]) => `<label class="share-row"><input type="checkbox" id="sec-${key}"${sectionOn(key, trip) ? ' checked' : ''}>
        <span>${esc(label)}<span class="fine-print share-sub">${esc(sub)}</span></span></label>`).join('')}
      <p class="fine-print">Turn off what this trip doesn't need. It disappears for everyone on the trip. Nothing is deleted, so turning it back on brings back what people already added. Only this trip's Venture Fellows and super admins can change this.</p>
      <div class="button-row"><button class="btn small" onclick="${save}"${s.busy ? ' disabled' : ''}>Save sections</button></div></div>`;
  }
  function readSections(){
    const out = {};
    SECTIONS.forEach(([key]) => { const box = document.getElementById('sec-' + key); out[key] = !box || box.checked; });
    return out;
  }
  function sectionsNotice(off){
    const names = SECTIONS.filter(([key]) => off && off[key] === false).map(([, label]) => label);
    return names.length ? `Saved. ${esc(names.join(' and '))} ${names.length === 1 ? 'is' : 'are'} off for this trip.` : 'Saved. Every section is on.';
  }
  async function saveSections(){
    if(s.busy || !canSetSections()) return;
    s.busy = true;
    let off;
    try{ off = await TripData.setTripFeatures(s.trip.id, readSections()); }
    finally{ s.busy = false; }
    s.trip.features = off && Object.keys(off).length ? off : null;
    s.notice = sectionsNotice(off);
    render();
    window.scrollTo({ top:0 });
  }

  // ---------- Travel ----------
  const legEmpty = l => !l || !(l.flight || l.airport || l.date || l.time);
  function timeText(hhmm){
    if(!hhmm) return '';
    const [h, m] = hhmm.split(':').map(Number);
    return new Date(2000, 0, 1, h, m).toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' });
  }
  function shortDay(iso){
    return iso ? isoDay(iso).toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric' }) : '';
  }
  function legText(l){
    return [l.date ? shortDay(l.date) : '', timeText(l.time), l.flight, l.airport].filter(Boolean).join(' · ');
  }
  function flightTask(me){
    const t = me.travel || {};
    const arrive = !legEmpty(t.arrive), depart = !legEmpty(t.depart);
    const sub = arrive && depart ? `Landing ${esc(legText(t.arrive))}.`
      : arrive ? 'Add your flight home too.'
      : 'So staff know when you land, and crew can share rides.';
    return task(arrive && depart, 'Add your flights', sub, 'travel');
  }
  function legFields(prefix, title, leg, placeholderAirport){
    leg = leg || {};
    return `<div class="leg-title">${title}</div>
      <div class="field-grid">
        <div><label class="plan-label" for="${prefix}Flight">Flight</label>
          <input id="${prefix}Flight" class="search-box" maxlength="40" placeholder="LATAM 287" value="${esc(leg.flight || '')}"></div>
        <div><label class="plan-label" for="${prefix}Airport">Airport</label>
          <input id="${prefix}Airport" class="search-box" maxlength="60" placeholder="${esc(placeholderAirport || 'PMC')}" value="${esc(leg.airport || '')}"></div>
        <div><label class="plan-label" for="${prefix}Date">Date</label>
          <input id="${prefix}Date" class="search-box" type="date" value="${esc(leg.date || '')}"></div>
        <div><label class="plan-label" for="${prefix}Time">Time <span class="optional">(local)</span></label>
          <input id="${prefix}Time" class="search-box" type="time" value="${esc(leg.time || '')}"></div>
      </div>`;
  }
  function travelRow(m, leg, staff){
    const me = s.me;
    return `<div class="person">
      <span class="avatar${isStaff(m) ? ' staff' : ''}" aria-hidden="true">${esc(initials(m.name))}</span>
      <div class="person-body"><div class="person-name">${esc(m.name)}${m.id === me.id ? ' <span class="you">(you)</span>' : ''}</div>
      <div class="person-sub">${esc([timeText(leg.time), leg.flight, leg.airport].filter(Boolean).join(' · ') || 'No details yet')}</div></div>
      ${staff && !m.travelShared ? `<span class="chip wait">Staff only</span>` : ''}</div>`;
  }
  // Everyone's arrivals or departures, by day, then time.
  function legListHtml(kind, people, staff){
    const rows = people.filter(m => m.travel && !legEmpty(m.travel[kind]))
      .map(m => ({ m, leg:m.travel[kind] }))
      .sort((a, b) => ((a.leg.date || '9999') + (a.leg.time || '99')).localeCompare((b.leg.date || '9999') + (b.leg.time || '99')) || a.m.name.localeCompare(b.m.name));
    if(!rows.length) return `<p class="fine-print">None yet.</p>`;
    let html = '', day = null;
    rows.forEach(({ m, leg }) => {
      const d = leg.date || '';
      if(d !== day){ day = d; html += `<div class="day-label">${esc(d ? shortDay(d) : 'Date not added')}</div>`; }
      html += travelRow(m, leg, staff);
    });
    return html;
  }
  function travelHtml(staff){
    const me = s.me;
    const info = s.trip.info || {};
    const mine = me.travel || {};
    const hasMine = !legEmpty(mine.arrive) || !legEmpty(mine.depart);
    let html = `<h2 class="trip-h2" tabindex="-1">Travel.</h2>
      <p class="subtext">Add your flights so staff know when you land, and crew can share rides.</p>`;
    if(info.airport || info.departAfter || info.meetTime){
      html += `<div class="review-card"><div class="review-head"><strong>From your staff</strong></div>` +
        factRows([['Fly into', esc(info.airport || '')], ['Be there by', esc(info.meetTime || '')], ['Fly home after', esc(info.departAfter || '')]]) + `</div>`;
    }
    html += `<div class="section-label">Your flights</div>`;
    if(s.travelEdit || !hasMine){
      html += `<div class="edit-card">
        ${legFields('arr', 'Arriving', mine.arrive, info.airport)}
        ${legFields('dep', 'Flying home', mine.depart, info.airport)}
        <label class="share-row"><input type="checkbox" id="travelShare"${me.travelShared ? ' checked' : ''}>
          <span>Show my flights to my crew<span class="fine-print share-sub">Staff on this trip always see them.</span></span></label>
        ${s.error ? `<p class="form-error" role="alert">${esc(s.error)}</p>` : ''}
        <div class="button-row"><button class="btn small" onclick="MyTrip.saveTravel()">Save flights</button>
        ${hasMine ? `<button class="btn secondary small" onclick="MyTrip.cancelTravel()">Cancel</button>` : ''}</div>
        <p class="fine-print">To remove one flight, clear its fields and save.</p></div>`;
    } else {
      html += `<div class="edit-card">` + factRows([
          ['Arriving', esc(legEmpty(mine.arrive) ? 'Not added yet' : legText(mine.arrive))],
          ['Flying home', esc(legEmpty(mine.depart) ? 'Not added yet' : legText(mine.depart))]]) +
        `<p class="fine-print">${me.travelShared ? 'Your crew and staff can see these.' : 'Only staff can see these.'}</p>
        <div class="button-row"><button class="btn secondary small" onclick="MyTrip.editTravel()">Edit</button>
        <button class="btn secondary small" onclick="MyTrip.removeTravel()">Remove my flights</button></div></div>`;
    }
    // Staff see everyone. Participants see themselves plus anyone who shares (the database
    // already leaves out flights that aren't shared with them).
    const people = staff ? s.members : s.members.filter(m => m.id === me.id || (m.travelShared && m.travel));
    html += `<div class="section-label">Arrivals</div>` + legListHtml('arrive', people, staff);
    html += `<div class="section-label">Flights home</div>` + legListHtml('depart', people, staff);
    if(staff){
      const none = s.members.filter(m => !m.travel || (legEmpty(m.travel.arrive) && legEmpty(m.travel.depart)));
      if(none.length) html += `<div class="section-label">No flights yet · ${none.length}</div><p class="fine-print">${esc(none.map(m => m.name).join(', '))}</p>`;
      html += `<button class="btn secondary small" style="margin-top:18px;" onclick="MyTrip.copyTravel()">Copy for a spreadsheet</button>
        <p class="fine-print">Copies everyone's flights, including private ones. Paste into Google Sheets or Excel.</p>`;
    } else {
      const hidden = s.members.filter(m => m.id !== me.id && !(m.travelShared && m.travel)).length;
      if(hidden) html += `<p class="fine-print" style="margin-top:18px;">${hidden} ${hidden === 1 ? 'person hasn’t' : 'people haven’t'} shared flights. Staff can see everyone's.</p>`;
    }
    return html;
  }

  // ---------- 1-1 ----------
  function oneOnOneHtml(){
    const me = s.me;
    const staff = staffMembers().filter(m => m.role === 'vf');
    let html = `<h2 class="trip-h2" tabindex="-1">Your 1-1.</h2>
      <p class="subtext">A short call with a Venture Fellow before the trip.</p>`;
    if(me.oneOnOne){
      html += `<div class="review-card ok"><div class="review-head"><strong>Booked</strong><span class="chip ok">✓</span></div>
        <p class="review-note">With ${esc(me.oneOnOne.withName)}, ${esc(stamp(me.oneOnOne.when))}.</p>
        <span class="text-link" onclick="MyTrip.clearBooking()">Change or cancel</span></div>`;
      return html;
    }
    html += `<div class="section-label">1. Pick a time</div>`;
    html += staff.length ? staff.map(m => {
      const url = m.bookingUrl && m.bookingUrl !== 'demo' ? safeUrl(m.bookingUrl) : null;
      const button = m.bookingUrl === 'demo'
        ? `<button class="btn secondary small" onclick="MyTrip.demoBooking('${m.id}')">Book with ${esc(m.name.split(' ')[0])}</button>`
        : url ? `<a class="btn secondary small link-btn" href="${esc(url)}" target="_blank" rel="noopener">Book with ${esc(m.name.split(' ')[0])} ↗</a>`
        : `<span class="fine-print">No booking link yet. Message them.</span>`;
      return `<div class="person"><span class="avatar staff" aria-hidden="true">${esc(initials(m.name))}</span>
        <div class="person-body"><div class="person-name">${esc(m.name)}</div><div class="person-sub">${esc(m.about || 'Venture Fellow')}</div></div>${button}</div>`;
    }).join('') : `<p class="fine-print">No Venture Fellows have joined yet.</p>`;
    html += `<div class="section-label">2. Tell your staff when</div>
      <div class="edit-card">
        <label class="plan-label" for="bookWith">With</label>
        <select id="bookWith" class="owned-select full">${staff.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join('')}</select>
        <label class="plan-label" for="bookWhen">Date and time</label>
        <input id="bookWhen" class="search-box" type="datetime-local">
        ${s.error ? `<p class="form-error" role="alert">${esc(s.error)}</p>` : ''}
        <button class="btn small" onclick="MyTrip.saveBooking()">Save</button>
      </div>`;
    return html;
  }
  function staffOneOnOneHtml(){
    const me = s.me;
    const people = participants();
    const mine = people.filter(m => m.oneOnOne && m.oneOnOne.withId === me.id).sort((a, b) => a.oneOnOne.when.localeCompare(b.oneOnOne.when));
    const others = people.filter(m => m.oneOnOne && m.oneOnOne.withId !== me.id);
    const notYet = people.filter(m => !m.oneOnOne);
    let html = `<h2 class="trip-h2" tabindex="-1">1-1s.</h2>
      <div class="edit-card">
        <label class="plan-label" for="myBooking">Your booking link</label>
        <input id="myBooking" class="search-box" type="url" maxlength="300" placeholder="https://calendly.com/your-name" value="${esc(me.bookingUrl && me.bookingUrl !== 'demo' ? me.bookingUrl : '')}">
        ${me.bookingUrl === 'demo' ? `<p class="fine-print">Demo: a sample link is set. Paste a real one to replace it.</p>` : ''}
        ${s.error ? `<p class="form-error" role="alert">${esc(s.error)}</p>` : ''}
        <button class="btn small" onclick="MyTrip.saveBookingLink()">Save link</button>
      </div>`;
    const row = m => personLine(m, `<span class="chip ok">${esc(stamp(m.oneOnOne.when))}</span>`, `MyTrip.openThread('${m.id}')`);
    html += `<div class="section-label">With you · ${mine.length}</div>` + (mine.map(row).join('') || `<p class="fine-print">None yet.</p>`);
    if(others.length) html += `<div class="section-label">With other staff · ${others.length}</div>` + others.map(m => personLine(m, `<span class="chip wait">${esc(m.oneOnOne.withName.split(' ')[0])} · ${esc(stamp(m.oneOnOne.when))}</span>`, `MyTrip.openThread('${m.id}')`)).join('');
    html += `<div class="section-label">Not booked · ${notYet.length}</div>` + (notYet.length ? notYet.map(m => personLine(m, `<span class="chip warn">Not yet</span>`, `MyTrip.openThread('${m.id}')`)).join('') : `<p class="fine-print">Everyone's booked.</p>`);
    return html;
  }

  // ---------- Trip board: yours, and what's new ----------
  const isMine = m => !!s.me && ((!!m.authorId && m.authorId === s.me.id) || m.mine === true || (!!m.anonOf && m.anonOf === s.me.id));
  // When you last saw the trip board, in this browser.
  const seenKey = () => 'wlv-board-seen:' + s.me.id;
  function unreadBoard(){
    if(!s.me || previewing()) return 0;
    let seen = '';
    try{ seen = localStorage.getItem(seenKey()) || ''; }catch(e){}
    return s.messages.filter(m => !m.thread && m.at > seen && !isMine(m)).length;
  }
  function markBoardSeen(){
    if(!s.me || previewing()) return;
    const board = s.messages.filter(m => !m.thread);
    if(board.length) try{ localStorage.setItem(seenKey(), board[board.length - 1].at); }catch(e){}
  }
  async function setBoardEmails(on){
    await TripData.setBoardEmails(s.trip.id, on);
    s.me.boardEmails = on;
    s.notice = on ? 'We’ll email you when someone posts on the trip board.' : 'No more emails about trip board posts. You can turn them back on here.';
    render();
  }

  // ---------- Program dashboard: every trip you staff (every trip, for super admins) ----------
  function dashLinkHtml(){
    if(!TripData.programDashboard || previewing()) return '';
    return `<div class="section-label">${s.admin ? 'Every trip' : 'All your trips'}</div>
      <button class="dash-link" onclick="MyTrip.openDashboard()">
        <span class="dash-link-text"><strong>Open the program dashboard</strong>
        <span>${s.admin ? 'Every expedition' : 'Every trip you staff'}: gear, packing, flights, and rentals side by side.</span></span>
        <span class="task-go" aria-hidden="true">›</span></button>`;
  }
  async function openDashboard(){
    s.dashBack = s.step;
    s.step = 'dash'; s.dash = null; s.notice = ''; s.error = '';
    render();
    window.scrollTo({ top:0 });
    try{ s.dash = await TripData.programDashboard(); }
    catch(e){ console.error(e); s.dash = []; s.error = friendly(e); }
    render();
    focusHeading(document.getElementById('screen-trip'));
  }
  function closeDashboard(){
    s.step = s.dashBack && s.dashBack !== 'dash' ? s.dashBack : (s.me ? 'in' : 'code');
    s.error = '';
    render();
    window.scrollTo({ top:0 });
  }
  // The numbers for one trip. The gear helpers read s.trip, so it's swapped in while counting.
  function tripStats(x){
    const saved = s.trip;
    s.trip = x.trip;
    try{
      const people = x.members.filter(m => m.role === 'participant');
      const hasGear = m => Object.keys(m.gear || {}).length > 0;
      const state = m => hasGear(m) ? reviewState(m).key : 'none';
      const n = k => people.filter(m => state(m) === k).length;
      const rentals = RENTABLE.map(c => [c, people.filter(m => isRental(m, c)).length]).filter(([, k]) => k);
      const packingTotal = packingItems().length;
      const exp = adminExpedition(x.trip);
      return {
        id:x.trip.id, name:exp.name || 'Trip', location:exp.location || '', starts:x.trip.starts, ends:x.trip.ends,
        role:x.memberRole || null, people:people.length, staff:x.members.filter(isStaff).length,
        ok:n('ok'), warn:n('warn'), changed:n('changed'), wait:n('wait'), none:n('none'), rentals,
        packed:packingTotal ? people.filter(m => { const c = packingCount(m); return c.total && c.done === c.total; }).length : null,
        flights:sectionOn('travel') ? people.filter(m => m.travel && !legEmpty(m.travel.arrive)).length : null,
        oneOnOne:sectionOn('oneOnOne') ? people.filter(m => m.oneOnOne).length : null,
        posts:x.boardPosts || 0,
        behind:people.filter(m => ['none', 'warn'].includes(state(m))).map(m => ({ name:m.name, why:state(m) === 'none' ? 'no gear yet' : 'changes requested' }))
      };
    } finally { s.trip = saved; }
  }
  function dashHtml(){
    const today = todayIso();
    let trips = [];
    try{ trips = (s.dash || []).map(tripStats); }catch(e){ console.error(e); }
    const current = trips.filter(t => !(t.ends && t.ends < today));
    const past = trips.filter(t => t.ends && t.ends < today);
    const sum = k => current.reduce((a, t) => a + (t[k] || 0), 0);
    const rentTotals = RENTABLE.map(c => [c, current.reduce((a, t) => a + ((t.rentals.find(r => r[0] === c) || [])[1] || 0), 0)]).filter(([, k]) => k);
    const body = !s.dash ? `<p class="subtext">Loading…</p>`
      : !trips.length ? `<p class="exp-empty">${s.admin ? 'No trips yet.' : 'You’re not staff on any trips yet.'}</p>`
      : `<div class="stat-grid">
          <div class="stat-tile static"><div class="num">${current.length}</div><div class="lbl">Upcoming trip${current.length === 1 ? '' : 's'}</div></div>
          <div class="stat-tile static"><div class="num">${sum('people')}</div><div class="lbl">Participants</div></div>
          <div class="stat-tile static"><div class="num">${sum('ok')}<span class="of"> / ${sum('people')}</span></div><div class="lbl">Gear verified</div></div>
          <div class="stat-tile static"><div class="num">${sum('none')}</div><div class="lbl">No gear added yet</div></div>
        </div>
        ${rentTotals.length ? `<div class="dash-rentals"><strong>Renting from WLV, upcoming trips:</strong> ${rentTotals.map(([c, k]) => `${esc(gearLabel(c))} ${k}`).join(' · ')}</div>` : ''}
        <div class="section-label">Upcoming · ${current.length}</div>
        ${current.length ? `<div class="dash-list">${current.map(dashTripHtml).join('')}</div>` : `<p class="fine-print">None.</p>`}
        ${past.length ? `<div class="section-label">Ended · ${past.length}</div><div class="dash-list">${past.map(dashTripHtml).join('')}</div>` : ''}`;
    return `<div class="trip-shell">
      <nav class="admin-bar">
        <span class="trip-nav-link" onclick="MyTrip.closeDashboard()">← Back</span>
        <span class="trip-nav-right"><button class="trip-signout" onclick="MyTrip.signOut()">Sign out</button></span>
      </nav>
      <main class="trip-inner dash wide">
        <div class="eyebrow">${s.admin ? 'Every trip' : 'Trips you staff'}</div>
        <h1 class="trip-h2" tabindex="-1">Program dashboard.</h1>
        <p class="subtext">Where each crew stands on gear, packing, flights, and 1-1s.</p>
        ${s.error ? `<p class="form-error" role="alert">${esc(s.error)}</p>` : ''}
        ${body}
      </main></div>`;
  }
  function dashTripHtml(t){
    const d = t.starts ? daysUntil(t.starts) : null;
    const when = d == null ? '' : d > 1 ? `${d} days to go` : d === 1 ? 'Starts tomorrow' : d === 0 ? 'Starts today' : t.ends && t.ends < todayIso() ? 'Ended' : 'On expedition';
    const segs = [['ok', 'Verified'], ['changed', 'Changed since checked'], ['wait', 'To check'], ['warn', 'Changes requested'], ['none', 'No gear yet']].filter(([k]) => t[k]);
    const of = (k, label) => t[k] == null ? '' : `<div class="dash-fact"><span>${label}</span><strong>${t[k]} of ${t.people}</strong></div>`;
    const behind = t.behind.slice(0, 8).map(b => `${esc(b.name)} <span class="fine">(${b.why})</span>`).join(', ') + (t.behind.length > 8 ? `, and ${t.behind.length - 8} more` : '');
    return `<section class="dash-trip">
      <div class="dash-head"><div><div class="person-name">${esc(t.name)}</div>
        <div class="person-sub">${esc(tripDates({ starts:t.starts, ends:t.ends }))}${when ? ' · ' + when : ''}</div></div>
        ${t.role ? `<span class="chip ok">${esc(ROLE_LABEL[t.role] || '')}</span>` : `<span class="chip wait">Not joined</span>`}</div>
      ${t.people ? `<div class="dash-bar" role="img" aria-label="${segs.map(([k, l]) => `${t[k]} ${l.toLowerCase()}`).join(', ')}">${segs.map(([k]) => `<span class="seg ${k}" style="flex:${t[k]}"></span>`).join('')}</div>
        <div class="dash-legend">${segs.map(([k, l]) => `<span><i class="dot ${k}"></i>${l} ${t[k]}</span>`).join('')}</div>` : `<p class="fine-print">No participants yet.</p>`}
      <div class="dash-facts">
        <div class="dash-fact"><span>Crew</span><strong>${t.people} participant${t.people === 1 ? '' : 's'} · ${t.staff} staff</strong></div>
        ${t.people ? of('packed', 'Packing list done') + of('flights', 'Flights added') + of('oneOnOne', '1-1s booked') : ''}
        ${t.rentals.length ? `<div class="dash-fact"><span>Renting from WLV</span><strong>${t.rentals.map(([c, k]) => `${esc(gearLabel(c))} ${k}`).join(' · ')}</strong></div>` : ''}
        <div class="dash-fact"><span>Trip board posts</span><strong>${t.posts}</strong></div>
      </div>
      ${t.behind.length ? `<p class="dash-behind"><strong>Behind on gear:</strong> ${behind}</p>` : ''}
      ${t.role ? `<button class="btn secondary small" onclick="MyTrip.switchTrip('${esc(t.id)}')">Open trip</button>`
        : `<p class="fine-print">To see its people, join it from <span class="text-link" onclick="MyTrip.openAdmin()">Admin</span>.</p>`}
    </section>`;
  }

  // ---------- Your trips (for people on more than one) ----------
  function tripsHtml(){
    const roleText = r => ROLE_LABEL[r] || '';
    const rows = s.myTrips.map(x => {
      const exp = adminExpedition(x.trip);
      const here = s.trip && s.trip.id === x.trip.id;
      return `<button class="member-head trip-pick${here ? ' here' : ''}" onclick="MyTrip.switchTrip('${esc(x.trip.id)}')">
        <span class="person-body"><span class="person-name">${esc(exp.name)}</span>
        <span class="person-sub">${esc(tripDates({ starts:x.trip.starts, ends:x.trip.ends }))} · ${esc(roleText(x.memberRole))}</span></span>
        ${here ? `<span class="chip ok">Open now</span>` : `<span class="task-go" aria-hidden="true">›</span>`}</button>`;
    }).join('');
    return `<div class="trip-shell">
      <nav class="admin-bar">
        <span class="trip-nav-link" onclick="MyTrip.closeTrips()">← Back</span>
        <span class="trip-nav-right">
          ${TripData.programDashboard && (s.admin || s.myTrips.some(x => x.memberRole !== 'participant')) ? `<button class="trip-signout" onclick="MyTrip.openDashboard()">Dashboard</button>` : ''}
          ${s.admin ? `<button class="trip-signout" onclick="MyTrip.openAdmin()">Admin</button>` : ''}
          <button class="trip-signout" onclick="MyTrip.signOut()">Sign out</button>
        </span>
      </nav>
      <main class="trip-inner">
        <h1 class="trip-h2" tabindex="-1">Your trips.</h1>
        <p class="subtext">Pick one to open. This browser remembers your choice.</p>
        <div class="trip-picks">${rows}</div>
      </main></div>`;
  }
  async function openTrips(){
    s.myTrips = await TripData.myTrips();
    s.step = 'trips'; s.notice = '';
    render();
    window.scrollTo({ top:0 });
    focusHeading(document.getElementById('screen-trip'));
  }
  function closeTrips(){
    s.step = s.me ? 'in' : 'code';
    render();
  }
  async function switchTrip(tripId){
    writeSession({ tripId });
    s.view = 'home'; s.notice = ''; s.error = ''; s.open = null; s.thread = null; s.msgTab = 'board';
    s.adminEdit = null; s.adminDraft = null;
    await resume();
    render();
    window.scrollTo({ top:0 });
    focusHeading(document.getElementById('screen-trip'));
  }

  // ---------- Manage trips (super admins) ----------
  // Admins add trips and change codes. The database checks every change (see admin_* in setup.sql).
  const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';  // no 0/O, 1/I/L
  function randomPart(){
    for(;;){
      const nums = new Uint32Array(4);
      crypto.getRandomValues(nums);
      const part = Array.from(nums, n => CODE_CHARS[n % CODE_CHARS.length]).join('');
      if(/[0-9]/.test(part)) return part;
    }
  }
  const CUSTOM = '__custom';  // "Not on the list" in the expedition picker
  const isCustom = t => String(t.expeditionId || '').startsWith('custom-');
  // A readable word for the code, e.g. 'ATACAMA' or 'PATAGONIA'. Typed-in trips use their name's first word.
  function codeWord(expeditionId, name){
    const id = String(expeditionId || '');
    const photo = PHOTOS.find(p => id.includes(p.match));
    const word = photo ? photo.match
      : id && id !== CUSTOM && !id.startsWith('custom-') ? id.split('-').filter(Boolean).pop()
      : String(name || '').split(/\s+/).find(w => /[a-z0-9]{3,}/i.test(w));
    return String(word || 'TRIP').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'TRIP';
  }
  const newCode = (d, staff) => `${codeWord(d.expeditionId, d.name)}${staff ? '-STAFF' : ''}-${randomPart()}`;
  const goodCode = c => c.length >= 8 && /[0-9]/.test(c);

  function adminExpedition(t){
    const live = (expeditionList || []).find(e => e.id === t.expeditionId);
    return live || Object.assign({ id:t.expeditionId, name:t.expeditionId }, t.fallback);
  }
  function dayText(iso){
    if(!iso) return '';
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
  }
  function tripDates(t){
    return t.starts ? dayText(t.starts) + (t.ends ? ' – ' + dayText(t.ends) : '') : 'No dates yet';
  }
  async function loadAdmin(){
    [s.adminTrips, s.admins, s.myTrips] = await Promise.all([TripData.adminTrips(), TripData.adminList(), TripData.myTrips()]);
    if(!s.adminName && s.me) s.adminName = s.me.name;
    s.step = 'admin';
  }
  function adminJoinName(){
    const name = val('admName');
    s.adminName = name;
    if(!name){
      s.error = 'Add your name first, as crews will see it.';
      render();
      const el = document.getElementById('admName');
      if(el) el.focus();
    }
    return name;
  }
  async function adminJoin(tripId){
    if(s.busy) return;
    const name = adminJoinName();
    if(!name) return;
    const t = s.adminTrips.find(x => x.id === tripId);
    s.error = ''; s.busy = true;
    try{ await TripData.adminJoin(tripId, name); }
    finally{ s.busy = false; }
    await loadAdmin();
    s.notice = `You joined ${esc(t ? adminExpedition(t).name : 'the trip')} as WLV admin. Click Open to see it.`;
    render();
    window.scrollTo({ top:0 });
  }
  async function adminJoinAll(){
    if(s.busy) return;
    const name = adminJoinName();
    if(!name) return;
    const left = s.adminTrips.filter(t => !(t.ends && t.ends < todayIso()) && !t.joined).length;
    if(!confirm(`Join ${left} trip${left === 1 ? '' : 's'} as WLV admin? You'll be listed in each crew, and you can leave any of them later.`)) return;
    s.error = ''; s.busy = true;
    let n = 0;
    try{ n = await TripData.adminJoinAll(name); }
    finally{ s.busy = false; }
    await loadAdmin();
    s.notice = `You joined ${n} trip${n === 1 ? '' : 's'} as WLV admin. Use Switch trip to move between them.`;
    render();
    window.scrollTo({ top:0 });
  }
  async function adminLeave(tripId){
    const t = s.adminTrips.find(x => x.id === tripId);
    const name = t ? adminExpedition(t).name : 'this trip';
    if(s.busy || !confirm(`Leave ${name}? You'll drop off its crew list. Your messages stay.`)) return;
    s.error = ''; s.busy = true;
    try{ await TripData.adminLeave(tripId); }
    finally{ s.busy = false; }
    if(s.trip && s.trip.id === tripId){
      s.trip = null; s.me = null; s.loaded = false;
      writeSession(null);
      refreshLinks(); buildTabs();
    }
    await loadAdmin();
    s.notice = `You left ${esc(name)}.`;
    render();
    window.scrollTo({ top:0 });
  }
  async function openAdmin(){
    if(!s.admin) return;
    if(s.preview) await exitPreview();
    s.error = ''; s.notice = '';
    await loadAdmin();
    render();
    window.scrollTo({ top:0 });
    focusHeading(document.getElementById('screen-trip'));
  }
  async function leaveAdmin(){
    s.adminEdit = null; s.adminDraft = null; s.error = ''; s.notice = '';
    await resume();  // picks up any change to your own trip's codes
    render();
    window.scrollTo({ top:0 });
  }
  function joinWithCode(){
    s.step = 'code'; s.error = ''; s.notice = '';
    render();
    focusHeading(document.getElementById('screen-trip'));
  }

  function adminHtml(){
    const today = todayIso();
    const ended = t => t.ends && t.ends < today;
    const current = s.adminTrips.filter(t => !ended(t));
    const past = s.adminTrips.filter(ended);
    const formOpen = !!s.adminEdit;
    return `<div class="trip-shell">
      <nav class="admin-bar">
        <span class="trip-nav-link" onclick="goToHero()">← Handbook</span>
        <span class="trip-nav-right">
          ${s.me || s.myTrips.length ? `<button class="trip-signout" onclick="MyTrip.leaveAdmin()">My expedition</button>`
            : `<button class="trip-signout" onclick="MyTrip.joinWithCode()">Join a trip</button>`}
          <button class="trip-signout" onclick="MyTrip.signOut()">Sign out</button>
        </span>
      </nav>
      <main class="trip-inner">
        <div class="eyebrow">Super admin</div>
        <h1 class="trip-h2">Manage trips.</h1>
        <p class="subtext">Add trips and change their codes. To see a trip's people, gear, and messages, join it.</p>
        ${s.notice ? `<div class="trip-notice" role="status">${s.notice}</div>` : ''}
        ${s.error && !formOpen ? `<p class="form-error" role="alert">${esc(s.error)}</p>` : ''}
        ${s.adminEdit === 'new' ? tripFormHtml(null)
          : `<div class="button-row"><button class="btn" onclick="MyTrip.adminEdit('new')"${formOpen ? ' disabled' : ''}>Add a trip</button>
            <button class="btn secondary" onclick="MyTrip.openDashboard()">Program dashboard</button></div>`}
        ${joinBoxHtml(current)}
        <div class="section-label">Trips · ${current.length}</div>
        ${current.map(adminTripHtml).join('') || `<p class="fine-print">No trips yet.</p>`}
        ${past.length ? `<div class="section-label">Ended · ${past.length}</div>` + past.map(adminTripHtml).join('') : ''}
        ${adminsHtml()}
        ${s.user ? `<p class="fine-print trip-device">Signed in as ${esc(s.user.email)}.</p>` : ''}
      </main></div>`;
  }
  // Your name for joining, and Join all.
  function joinBoxHtml(current){
    const left = current.filter(t => !t.joined).length;
    return `<div class="edit-card">
      <label class="plan-label" for="admName">Your name on trips you join</label>
      <input id="admName" class="search-box" maxlength="40" autocomplete="name" placeholder="Alex Park" value="${esc(s.adminName)}">
      <p class="fine-print">You'll be listed in that trip's crew as WLV admin, with the same access as its staff: gear, flights, private messages, and trip info. You can leave any time.</p>
      <button class="btn small" onclick="MyTrip.adminJoinAll()"${left ? '' : ' disabled'}>${left ? `Join all current trips (${left})` : 'On every current trip'}</button>
    </div>`;
  }
  // Who else is a super admin, and the box to add one.
  function adminsHtml(){
    const day = iso => new Date(iso).toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
    return `<div class="section-label" id="admins">Admins · ${s.admins.length}</div>
      ${s.admins.map(a => `<div class="person">
        <span class="avatar staff" aria-hidden="true">${esc(initials(a.email))}</span>
        <div class="person-body"><div class="person-name admin-email">${esc(a.email)}${a.you ? ' <span class="you">(you)</span>' : ''}</div>
          <div class="person-sub">${a.addedBy ? `Added by ${esc(a.addedBy)}, ` : 'Added '}${esc(day(a.addedAt))}</div></div>
        ${a.you ? '' : `<button class="btn secondary small" onclick="MyTrip.adminRemove('${esc(a.userId)}')">Remove</button>`}
      </div>`).join('')}
      <form class="edit-card admin-add" onsubmit="event.preventDefault(); MyTrip.adminAdd();" novalidate>
        <label class="plan-label" for="admEmail">Add an admin</label>
        <div class="code-field">
          <input id="admEmail" class="search-box" type="email" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="their account email">
          <button class="btn small" type="submit">Add</button>
        </div>
        ${s.adminError ? `<p class="form-error" role="alert">${esc(s.adminError)}</p>` : ''}
        <p class="fine-print">They need an account first: they create an account under "Log into your expedition" with this email. Admins can add trips, change codes, and add or remove admins.</p>
      </form>`;
  }
  function adminTripHtml(t){
    const exp = adminExpedition(t);
    const counts = `${t.participants} participant${t.participants === 1 ? '' : 's'} · ${t.staff} staff`;
    const photo = photoFor(exp, t);
    const head = `<div class="admin-trip-head">
        <div><div class="person-name">${esc(exp.name)}${t.joined ? ' <span class="chip ok">Joined</span>' : ''}</div>
        <div class="person-sub">${esc(tripDates(t))} · ${esc(counts)}</div>
        <div class="person-sub">${t.gearList ? 'Own gear list' : estimateFor(t.expeditionId) ? 'Gear: site estimate' : 'No gear list yet'}${t.photo ? ' · Own photo' : ''}${SECTIONS.filter(([key]) => !sectionOn(key, t)).map(([, label]) => ' · ' + label + ' off').join('')}</div></div>
        ${photo ? `<img class="admin-thumb" src="${esc(photo.file)}" alt="" loading="lazy">` : ''}</div>`;
    if(s.adminEdit === t.id){
      const panel = s.adminPanel === 'people' ? peoplePanelHtml(t) : s.adminPanel === 'photo' ? photoFormHtml(t) : s.adminPanel === 'gear' ? gearFormHtml(t)
        : s.adminPanel === 'sections' ? `<div class="admin-form"><div class="person-name">Sections</div>${sectionsFormHtml(t, 'MyTrip.adminSaveSections()')}
            <div class="button-row"><button class="btn secondary small" onclick="MyTrip.adminCancel()">Cancel</button></div></div>`
        : tripFormHtml(t);
      return `<div class="edit-card admin-trip open">${head}${panel}</div>`;
    }
    return `<div class="edit-card admin-trip">${head}
      <div class="admin-codes">
        <div><div class="code-label">Participant code</div><div class="code-value">${esc(t.code)}</div></div>
        <div><div class="code-label">Staff code</div><div class="code-value">${esc(t.staffCode)}</div></div>
      </div>
      <div class="button-row">
        ${t.joined ? `<button class="btn small" onclick="MyTrip.switchTrip('${esc(t.id)}')">Open</button>`
          : `<button class="btn small" onclick="MyTrip.adminJoin('${esc(t.id)}')">Join</button>`}
        ${t.joined ? `<button class="btn secondary small" onclick="MyTrip.adminPreview('${esc(t.id)}')">View as participant</button>` : ''}
        <button class="btn secondary small" onclick="MyTrip.adminEdit('${esc(t.id)}')"${s.adminEdit ? ' disabled' : ''}>Change codes or dates</button>
        <button class="btn secondary small" onclick="MyTrip.adminPhoto('${esc(t.id)}')"${s.adminEdit ? ' disabled' : ''}>Photo</button>
        <button class="btn secondary small" onclick="MyTrip.adminGear('${esc(t.id)}')"${s.adminEdit ? ' disabled' : ''}>Gear list</button>
        ${TripData.adminTripPeople ? `<button class="btn secondary small" onclick="MyTrip.adminPeople('${esc(t.id)}')"${s.adminEdit ? ' disabled' : ''}>People</button>` : ''}
        <button class="btn secondary small" onclick="MyTrip.adminSections('${esc(t.id)}')"${s.adminEdit ? ' disabled' : ''}>Sections</button>
        <button class="btn secondary small" onclick="MyTrip.copy('${esc(inviteLink(t.code))}', 'Invite link copied.')">Copy invite link</button>
      </div>
      ${t.joinedAs === 'admin' ? `<p class="fine-print">You're on this trip as WLV admin. <span class="text-link" onclick="MyTrip.adminLeave('${esc(t.id)}')">Leave it</span></p>`
        : t.joined ? `<p class="fine-print">You're on this trip as ${esc((ROLE_LABEL[t.joinedAs] || 'a member').replace(/^(?=[VG])/, 'a '))}.</p>` : ''}
      </div>`;
  }
  // The add form (t = null) or the edit form for trip t.
  function tripFormHtml(t){
    const d = s.adminDraft || {};
    const isNew = !t;
    const exps = (expeditionList || []).slice().sort((a, b) => (a.program || '').localeCompare(b.program || '') || a.name.localeCompare(b.name));
    const program = e => e.program === 'mba' ? 'MBA' : e.program === 'undergrad' ? 'Undergrad' : '';
    const custom = isNew ? d.expeditionId === CUSTOM : isCustom(t);
    const codeField = (id, label, value, staff) => `
      <label class="plan-label" for="${id}">${label}</label>
      <div class="code-field">
        <input id="${id}" class="search-box code-input" maxlength="40" autocomplete="off" data-1p-ignore data-lpignore="true" data-bwignore autocapitalize="characters" spellcheck="false" value="${esc(value || '')}">
        <button class="btn secondary small" type="button" onclick="MyTrip.adminNewCode(${staff})">New</button>
      </div>`;
    // autocomplete off, and field ids and labels that don't look like a person's name or address:
    // browsers and password managers were filling the admin's own name into the trip's name.
    const noFill = 'autocomplete="off" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"';
    return `<form class="${isNew ? 'edit-card ' : ''}admin-form" autocomplete="off" onsubmit="event.preventDefault(); MyTrip.adminSave();" oninput="MyTrip.readDraft(event)" novalidate>
      ${isNew ? `<div class="person-name">New trip</div>
        <label class="plan-label" for="admExp">Expedition</label>
        <select id="admExp" class="owned-select full" onchange="MyTrip.adminPickExpedition()">
          <option value="">Pick one…</option>
          ${exps.map(e => `<option value="${esc(e.id)}"${d.expeditionId === e.id ? ' selected' : ''}>${esc(e.name)}${program(e) ? ' · ' + program(e) : ''}${e.when ? ' · ' + esc(e.when) : ''}</option>`).join('')}
          <option value="${CUSTOM}"${custom ? ' selected' : ''}>Not on the list: type it in</option>
        </select>
        ${!expeditionList ? `<p class="fine-print">${expeditionLoadFailed ? "Couldn't load the expedition list. You can still type a trip in." : 'Loading the expedition list…'}</p>` : ''}` : ''}
      ${custom ? `
        <label class="plan-label" for="admTripTitle">Trip title</label>
        <input id="admTripTitle" name="wlv-trip-title" class="search-box" maxlength="120" ${noFill} spellcheck="false" placeholder="LGST-2600 Harpers Ferry" value="${esc(d.name || '')}" onchange="MyTrip.adminNameChanged()">
        <label class="plan-label" for="admTripWhere">Where <span class="optional">(optional)</span></label>
        <input id="admTripWhere" name="wlv-trip-where" class="search-box" maxlength="120" ${noFill} placeholder="Harpers Ferry, West Virginia" value="${esc(d.location || '')}">` : ''}
      <div class="admin-dates">
        <div><label class="plan-label" for="admStarts">First day</label>
          <input id="admStarts" class="search-box" type="date" value="${esc(d.starts || '')}"></div>
        <div><label class="plan-label" for="admEnds">Last day <span class="optional">(optional)</span></label>
          <input id="admEnds" class="search-box" type="date" value="${esc(d.ends || '')}"></div>
      </div>
      ${codeField('admCode', 'Participant code', d.code, false)}
      ${codeField('admStaffCode', 'Staff code <span class="optional">(Venture Fellows and guides)</span>', d.staffCode, true)}
      <p class="fine-print">At least 8 characters, including a number. “New” makes a hard-to-guess one.${isNew ? '' : ' People already on the trip stay on it. The old codes stop working.'}${custom && isNew ? ' Trips you type in have no gear estimate, so My gear won’t check against one.' : ''}</p>
      ${s.error ? `<p class="form-error" role="alert">${esc(s.error)}</p>` : ''}
      <div class="button-row">
        <button class="btn small" type="submit"${s.busy ? ' disabled' : ''}>${s.busy ? 'Saving…' : isNew ? 'Add trip' : 'Save'}</button>
        <button class="btn secondary small" type="button" onclick="MyTrip.adminCancel()">Cancel</button>
      </div>
      ${!isNew && TripData.adminDeleteTrip ? `<div class="danger-zone">
        <p class="fine-print">Delete this trip for good: its people, gear lists, flights, 1-1s, and messages. This can't be undone.</p>
        <button class="btn secondary small danger" type="button" onclick="MyTrip.adminDeleteTrip('${esc(t.id)}')"${s.busy ? ' disabled' : ''}>Delete trip</button>
      </div>` : ''}</form>`;
  }
  // ---------- A trip's photo (super admins) ----------
  function photoFormHtml(t){
    const exp = adminExpedition(t);
    const photo = photoFor(exp, t);
    const picked = s.photoPick;
    const shown = picked ? picked.url : photo ? photo.file : '';
    return `<form class="admin-form" onsubmit="event.preventDefault(); MyTrip.adminSavePhoto();" novalidate>
      <div class="person-name">Photo</div>
      ${shown ? `<img class="admin-photo-preview" src="${esc(shown)}" alt="${picked ? 'The photo you picked' : 'The photo shown now'}">` : ''}
      <p class="fine-print">${picked ? `Picked: ${esc(picked.name)}. Save to use it.`
        : t.photo ? "This trip's own photo."
        : photo ? "Showing the site's photo for this expedition."
        : 'No photo yet, so the trip page has a plain header.'} The photo is the background of the trip's page and its join screen.</p>
      <label class="plan-label" for="admPhotoFile">${t.photo || photo ? 'Upload a different photo' : 'Upload a photo'}</label>
      <input id="admPhotoFile" class="file-input" type="file" accept="image/jpeg,image/png,image/webp" onchange="MyTrip.pickPhoto(this)">
      <label class="plan-label" for="admPhotoCredit">Credit <span class="optional">(optional)</span></label>
      <input id="admPhotoCredit" class="search-box" maxlength="120" placeholder="Photo: Sam Okafor" value="${esc(s.photoCredit != null ? s.photoCredit : (t.photo && t.photo.credit) || '')}" oninput="MyTrip.photoCredit(this.value)">
      <p class="fine-print">Wide landscape photos work best. Large photos are shrunk before uploading. Anyone with the photo's link can open it, so use one you have the right to share.</p>
      ${s.error ? `<p class="form-error" role="alert">${esc(s.error)}</p>` : ''}
      <div class="button-row">
        <button class="btn small" type="submit"${s.busy || (!picked && !t.photo) ? ' disabled' : ''}>${s.busy ? 'Saving…' : 'Save photo'}</button>
        ${t.photo ? `<button class="btn secondary small" type="button" onclick="MyTrip.adminClearPhoto()"${s.busy ? ' disabled' : ''}>${PHOTOS.some(p => String(t.expeditionId).includes(p.match)) ? 'Use the site’s photo' : 'Remove photo'}</button>` : ''}
        <button class="btn secondary small" type="button" onclick="MyTrip.adminCancel()">Cancel</button>
      </div></form>`;
  }
  function adminPhoto(id){
    if(!s.adminTrips.some(t => t.id === id)) return;
    s.error = ''; s.notice = '';
    s.adminEdit = id; s.adminPanel = 'photo'; s.photoPick = null; s.photoCredit = null;
    render();
    const el = document.getElementById('admPhotoFile');
    if(el) el.focus();
  }
  function pickPhoto(input){
    const file = input.files && input.files[0];
    if(s.photoPick) URL.revokeObjectURL(s.photoPick.url);
    s.photoPick = null; s.error = '';
    if(file && !/^image\/(jpeg|png|webp)$/.test(file.type)) s.error = 'Pick a JPG, PNG, or WebP photo.';
    else if(file && file.size > 40 * 1024 * 1024) s.error = 'That file is too big. Pick one under 40 MB.';
    else if(file) s.photoPick = { file, name:file.name, url:URL.createObjectURL(file) };
    render();
  }
  function photoCredit(value){ s.photoCredit = value; }
  // Big photos are shrunk to 2000 pixels on the long side and saved as JPEG, so pages load fast.
  async function shrinkPhoto(file){
    const url = URL.createObjectURL(file);
    try{
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(plainError("Couldn't read that photo. Try a JPG or PNG."));
        i.src = url;
      });
      const scale = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';  // transparent PNGs get a white background, not black
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      if(!blob) throw plainError("Couldn't read that photo. Try a JPG or PNG.");
      if(blob.size > 5 * 1024 * 1024) throw plainError('That photo is still too big after shrinking. Try another one.');
      return blob;
    } finally { URL.revokeObjectURL(url); }
  }
  async function adminSavePhoto(){
    if(s.busy) return;
    const t = s.adminTrips.find(x => x.id === s.adminEdit);
    if(!t) return;
    const credit = val('admPhotoCredit');
    const old = t.photo && t.photo.path;
    if(!s.photoPick && !old){ s.error = 'Pick a photo first.'; render(); return; }
    s.error = ''; s.busy = true;
    render();
    try{
      if(s.photoPick) await TripData.adminSetPhoto(t.id, await shrinkPhoto(s.photoPick.file), credit, old);
      else await TripData.adminSetPhoto(t.id, null, credit, old);
    } finally { s.busy = false; }
    s.notice = s.photoPick ? `Photo saved for ${esc(adminExpedition(t).name)}.` : 'Credit saved.';
    if(s.photoPick) URL.revokeObjectURL(s.photoPick.url);
    s.adminEdit = null; s.adminPanel = null; s.photoPick = null; s.photoCredit = null;
    await loadAdmin();
    render();
    window.scrollTo({ top:0 });
  }
  async function adminClearPhoto(){
    const t = s.adminTrips.find(x => x.id === s.adminEdit);
    if(!t || !t.photo || s.busy || !confirm(`Remove this trip's own photo? It's deleted, and the trip goes back to the site's photo, if there is one.`)) return;
    s.error = ''; s.busy = true;
    try{ await TripData.adminClearPhoto(t.id, t.photo.path); }
    finally{ s.busy = false; }
    s.notice = 'Photo removed.';
    s.adminEdit = null; s.adminPanel = null; s.photoPick = null; s.photoCredit = null;
    await loadAdmin();
    render();
    window.scrollTo({ top:0 });
  }

  // ---------- A trip's gear list (super admins) ----------
  // Starts from the trip's own list, else the site's estimate for the expedition, else these.
  // (A function: index.html's PERSONAL_GEAR doesn't exist yet when this file loads.)
  const gearDefaults = () => ({ items:PERSONAL_GEAR.slice(), coldestTempF:40, tripLengthNights:5,
    terrain:'backpacking', rainLikelihood:'regular', headlampUse:'backpacking' });
  // Ready-made gear lists. The admin reviews it in the form, then saves.
  const PACKING_PRESETS = [{
    label:'LGST-2600 Harpers Ferry (Spring 2027)',
    list:{ items:['jacket', 'headlamp', 'baselayer', 'rainpants'], coldestTempF:20, rainLikelihood:'regular', headlampUse:'camp',
      note:'Everything here is required: bring it to the Gear and Preparation class. Expect rain. March days run from the 30s to the high 50s °F, with nights in the 20s. Layer wool or synthetics, no cotton. Base layers: 1-2 tops and 1-2 bottoms. WLV provides your sleeping bag, foam sleeping pad, large backpack, tents, cooking gear, first aid, and navigation. To bring your own sleeping bag, check its specs with WLV first.',
      extras:[
        'Fleece top (1): Fleece jacket or wool sweater. No cotton jackets or hoodies.',
        'Synthetic puffy jacket (1): Warm, synthetic-fill, and fits over your base layers and fleece.',
        'Technical T-shirts (2): Lightweight synthetic or wool. No cotton.',
        'Fleece pants (1): Heavier weight, to fit over your base layer bottoms. No cotton sweatpants.',
        'Hiking pants (1): Nylon shell, quick-dry (track pants). No cotton blends or jeans.',
        "Underwear and sports bras (2-3): Synthetic preferred. Women's cotton briefs are fine.",
        'Sun hat (1): A baseball cap for sun protection.',
        'Warm hat (1): Thick enough to keep your head and ears warm on cold nights.',
        'Gloves (1): Wool or fleece.',
        'Athletic sneakers (1): Sturdy, with good tread, for biking and hiking.',
        'Wool socks (3): Mid-weight wool hiking socks. No cotton.',
        'Water shoes or old sneakers (1): Sturdy, for the paddling section and getting in and out of boats.',
        'Insulated mug or thermos (1): 12-20 oz, for hot drinks on cold mornings and evenings.',
        'Bowl with a lid (1): Snap or screw-on lid. Sturdy, non-glass Tupperware works great.',
        'Spoon (1): A sturdy metal spoon works fine.',
        '32 oz water bottles (2): Nalgene-style, with a lid that seals.',
        'Extra headlamp batteries: No handheld flashlights.',
        "Watch (1): Doesn't need to be a smart watch. Keeping time matters on this trip.",
        'Sunscreen (1): A small bottle, 3-6 oz.',
        "Sunglasses (1): With a strap, so they don't get lost during activities.",
        'Toiletries: Toothbrush, toothpaste, feminine hygiene supplies, etc. Travel sizes are perfect.',
        "Medications, glasses, and contacts: Medications in a sealed ziplock bag, glasses in a case. You don't need a first aid kit.",
        'Notebook and pen (1): For taking notes during the Venture.',
        'Bandanas (1-2): Always handy.',
        "Day pack (1): Fits two 32 oz bottles, a few layers, and a packed lunch. You'll wear it while biking."
      ] }
  }];
  function usePackingPreset(i){
    const preset = PACKING_PRESETS[i];
    if(!preset || !s.gearDraft) return;
    readGearDraft();
    s.gearDraft = Object.assign(s.gearDraft, JSON.parse(JSON.stringify(preset.list)));
    s.notice = '';
    render();
    const box = document.getElementById('glExtras');
    if(box) box.scrollIntoView({ block:'center' });
  }
  const GEAR_SELECTS = [['glTerrain', 'terrain', 'shoes', 'Terrain'], ['glRain', 'rainLikelihood', 'jacket', 'Rain'],
    ['glHeadlamp', 'headlampUse', 'headlamp', 'Headlamp use']];
  const wholeNumber = (v, lo, hi) => /^-?\d+$/.test(String(v).trim()) && +v >= lo && +v <= hi;
  function gearFormHtml(t){
    const d = s.gearDraft;
    const est = estimateFor(t.expeditionId);
    const options = (cat, value) => CATEGORIES[cat].sizing.options.map(o =>
      `<option value="${esc(o.value)}"${o.value === value ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
    return `<form class="admin-form" onsubmit="event.preventDefault(); MyTrip.adminSaveGear();" oninput="MyTrip.readGearDraft()" onchange="MyTrip.readGearDraft()" novalidate>
      <div class="person-name">Gear list</div>
      <p class="fine-print">${t.gearList ? `This trip has its own list${t.gearList.at ? `, saved ${esc(stamp(t.gearList.at))}` : ''}.`
        : est ? "Starting from the site's estimate for this expedition."
        : 'This trip has no estimate, so this starts from typical values.'}
        It's for this trip only: its participants see it in My gear and Trip info, and its staff check gear against it. The public expedition finder keeps showing the estimate.</p>
      <fieldset class="gear-items"><legend class="plan-label">Gear the site checks</legend>
        ${PERSONAL_GEAR.map(cat => `<label class="share-row"><input type="checkbox" name="glItem" value="${cat}"${d.items.includes(cat) ? ' checked' : ''}><span>${esc(gearLabel(cat))}</span></label>`).join('')}
      </fieldset>
      <div class="field-grid">
        <div><label class="plan-label" for="glTemp">Coldest night (°F)</label>
          <input id="glTemp" class="search-box" type="number" inputmode="numeric" min="-60" max="110" step="1" value="${esc(d.coldestTempF)}"></div>
        <div><label class="plan-label" for="glNights">Nights</label>
          <input id="glNights" class="search-box" type="number" inputmode="numeric" min="0" max="60" step="1" value="${esc(d.tripLengthNights)}"></div>
      </div>
      ${GEAR_SELECTS.map(([id, key, cat, label]) => `<label class="plan-label" for="${id}">${label}</label>
        <select id="${id}" class="owned-select full">${options(cat, d[key])}</select>`).join('')}
      <div class="gear-preview" id="glPreview" aria-live="polite">${gearPreviewHtml(d)}</div>
      <label class="plan-label" for="glNote">Note for the crew <span class="optional">(optional)</span></label>
      <textarea id="glNote" class="trip-textarea" maxlength="500" placeholder="Trekking poles strongly recommended.">${esc(d.note || '')}</textarea>
      <label class="plan-label" for="glExtras">Packing list <span class="optional">(optional, one item per line)</span></label>
      <textarea id="glExtras" class="trip-textarea" rows="10" placeholder="Wool socks (3): Mid-weight, no cotton&#10;Headlamp batteries&#10;Bowl with lid: Sturdy, not glass">${esc((d.extras || []).join('\n'))}</textarea>
      <p class="fine-print">Write each line as <strong>Item (amount): notes</strong>; the amount and notes are optional. The site doesn't check these: participants say what they're bringing and can add a photo, and staff see it. Up to 60 lines.</p>
      <div class="preset-row"><span class="fine-print">Start from a packing list:</span>
        ${PACKING_PRESETS.map((p, i) => `<button class="btn secondary small" type="button" onclick="MyTrip.usePackingPreset(${i})">${esc(p.label)}</button>`).join('')}</div>
      ${s.error ? `<p class="form-error" role="alert">${esc(s.error)}</p>` : ''}
      <div class="button-row">
        <button class="btn small" type="submit"${s.busy ? ' disabled' : ''}>${s.busy ? 'Saving…' : 'Save gear list'}</button>
        ${t.gearList ? `<button class="btn secondary small" type="button" onclick="MyTrip.adminClearGear()"${s.busy ? ' disabled' : ''}>${est ? 'Go back to the estimate' : 'Remove the list'}</button>` : ''}
        <button class="btn secondary small" type="button" onclick="MyTrip.adminCancel()">Cancel</button>
      </div></form>`;
  }
  // What participants will be asked for, as the admin edits.
  function gearPreviewHtml(d){
    if(!wholeNumber(d.coldestTempF, -60, 110) || !wholeNumber(d.tripLengthNights, 0, 60)) return `<p class="fine-print">Add the coldest night and the number of nights to see what this asks for.</p>`;
    const needs = tripNeeds(Object.assign({}, d, { coldestTempF:+d.coldestTempF, tripLengthNights:+d.tripLengthNights }));
    if(!needs.length) return `<p class="fine-print">Nothing is checked, so participants only see the note and the list below.</p>`;
    return `<div class="plan-label">Participants will need</div><ul class="extras-list">${needs.map(n => `<li>${esc(shortNeed(n.cat, n.required))}</li>`).join('')}</ul>`;
  }
  function adminGear(id){
    const t = s.adminTrips.find(x => x.id === id);
    if(!t) return;
    const start = t.gearList || estimateFor(t.expeditionId) || gearDefaults();
    s.gearDraft = Object.assign(gearDefaults(), JSON.parse(JSON.stringify(start)));
    s.gearDraft.items = (start.items || []).filter(c => PERSONAL_GEAR.includes(c));
    s.error = ''; s.notice = '';
    s.adminEdit = id; s.adminPanel = 'gear';
    render();
    const el = document.querySelector('input[name="glItem"]');
    if(el) el.focus();
  }
  function readGearDraft(){
    const d = s.gearDraft;
    if(!d) return d;
    const boxes = Array.from(document.querySelectorAll('input[name="glItem"]'));
    if(boxes.length) d.items = boxes.filter(b => b.checked).map(b => b.value);
    const read = (id, key) => { const el = document.getElementById(id); if(el) d[key] = el.value; };
    read('glTemp', 'coldestTempF'); read('glNights', 'tripLengthNights');
    GEAR_SELECTS.forEach(([id, key]) => read(id, key));
    read('glNote', 'note');
    const extras = document.getElementById('glExtras');
    if(extras) d.extras = extras.value.split('\n').map(x => x.trim()).filter(Boolean);
    const preview = document.getElementById('glPreview');
    if(preview) preview.innerHTML = gearPreviewHtml(d);
    return d;
  }
  async function adminSaveGear(){
    if(s.busy) return;
    const d = readGearDraft();
    const id = s.adminEdit;
    s.error = '';
    if(!wholeNumber(d.coldestTempF, -60, 110)) s.error = 'Add the coldest night, in whole °F between -60 and 110.';
    else if(!wholeNumber(d.tripLengthNights, 0, 60)) s.error = 'Add the number of nights, from 0 to 60.';
    else if(d.extras.length > 60) s.error = 'Keep the packing list to 60 lines.';
    else if(d.extras.some(x => x.length > 200)) s.error = 'Keep each packing list line under 200 characters.';
    else if(!d.items.length && !d.extras.length && !String(d.note || '').trim()) s.error = 'Check at least one kind of gear, or add a note or something to bring.';
    if(s.error){ render(); return; }
    const list = { items:d.items, coldestTempF:+d.coldestTempF, tripLengthNights:+d.tripLengthNights,
      terrain:d.terrain, rainLikelihood:d.rainLikelihood, headlampUse:d.headlampUse, note:d.note || '', extras:d.extras };
    s.busy = true;
    render();
    let saved;
    try{ saved = await TripData.adminSetGearList(id, list); }
    finally{ s.busy = false; }
    gearListChanged(id, saved);
    s.notice = 'Gear list saved. People on this trip see it now.';
    s.adminEdit = null; s.adminPanel = null; s.gearDraft = null;
    await loadAdmin();
    render();
    window.scrollTo({ top:0 });
  }
  async function adminClearGear(){
    const id = s.adminEdit;
    if(s.busy || !confirm("Delete this trip's own gear list? The trip goes back to the site's estimate, if there is one.")) return;
    s.error = ''; s.busy = true;
    try{ await TripData.adminSetGearList(id, null); }
    finally{ s.busy = false; }
    gearListChanged(id, null);
    s.notice = 'Gear list removed.';
    s.adminEdit = null; s.adminPanel = null; s.gearDraft = null;
    await loadAdmin();
    render();
    window.scrollTo({ top:0 });
  }
  // If it's the trip you're on, use the new list right away.
  function gearListChanged(tripId, list){
    if(!s.trip || s.trip.id !== tripId) return;
    if(list) s.trip.gearList = list; else delete s.trip.gearList;
    applyGearList();
  }

  // ---------- Deleting a trip, from Manage trips ----------
  async function adminDeleteTrip(tripId){
    const t = s.adminTrips.find(x => x.id === tripId);
    if(!t || s.busy) return;
    const name = adminExpedition(t).name;
    const people = t.participants + t.staff;
    const typed = prompt(`Delete ${name}?\n\nThis removes the trip and everything on it${people ? `, including its ${people} ${people === 1 ? 'person' : 'people'}` : ''}: gear lists, flights, 1-1s, and messages. It can't be undone.\n\nType DELETE to confirm.`);
    if(typed == null) return;
    if(typed.trim().toUpperCase() !== 'DELETE'){ s.error = 'Not deleted. Type DELETE to confirm.'; render(); return; }
    s.busy = true; s.error = '';
    try{ await TripData.adminDeleteTrip(tripId); }
    finally{ s.busy = false; }
    if(s.trip && s.trip.id === tripId){
      s.trip = null; s.me = null; s.loaded = false;
      writeSession(null);
      refreshLinks(); buildTabs();
    }
    s.adminEdit = null; s.adminPanel = null; s.adminDraft = null;
    s.dash = null;
    await loadAdmin();
    s.notice = `${esc(name)} was deleted.`;
    render();
    window.scrollTo({ top:0 });
  }

  // ---------- People, from Manage trips ----------
  // Everyone on a trip, with Remove, whether or not you've joined it.
  function peoplePanelHtml(t){
    const list = s.adminPeople;
    const rows = !list ? `<p class="fine-print">Loading…</p>`
      : !list.length ? `<p class="fine-print">Nobody has joined yet.</p>`
      : list.map(p => `<div class="person">
          <span class="avatar${p.role !== 'participant' ? ' staff' : ''}" aria-hidden="true">${esc(initials(p.name))}</span>
          <div class="person-body"><div class="person-name">${esc(p.name)}${p.you ? ' <span class="you">(you)</span>' : ''}</div>
            <div class="person-sub">${esc(ROLE_LABEL[p.role] || p.role)}${p.about ? ' · ' + esc(p.about) : ''} · joined ${esc(dayText(String(p.joinedAt).slice(0, 10)))}${p.gearItems ? ` · ${p.gearItems} gear item${p.gearItems === 1 ? '' : 's'}` : ''}</div></div>
          ${p.you ? '' : `<button class="btn secondary small danger" onclick="MyTrip.adminRemovePerson('${esc(p.id)}')"${s.busy ? ' disabled' : ''}>Remove</button>`}
        </div>`).join('');
    return `<div class="admin-form"><div class="person-name">People · ${list ? list.length : '…'}</div>
      <p class="fine-print">Removing someone deletes their gear, flights, 1-1, and private messages on this trip. Their trip board posts stay. They can rejoin with the code, so change the codes too if they shouldn't.</p>
      ${s.error ? `<p class="form-error" role="alert">${esc(s.error)}</p>` : ''}
      ${rows}
      <div class="button-row"><button class="btn secondary small" onclick="MyTrip.adminCancel()">Done</button></div></div>`;
  }
  async function adminPeople(id){
    if(!s.adminTrips.some(t => t.id === id)) return;
    s.error = ''; s.notice = '';
    s.adminEdit = id; s.adminPanel = 'people'; s.adminPeople = null;
    render();
    try{ s.adminPeople = await TripData.adminTripPeople(id); }
    catch(e){ s.adminPeople = []; throw e; }
    render();
  }
  async function adminRemovePerson(memberId){
    const p = (s.adminPeople || []).find(x => x.id === memberId);
    if(!p || s.busy) return;
    const t = s.adminTrips.find(x => x.id === s.adminEdit);
    if(!confirm(`Remove ${p.name} from ${t ? adminExpedition(t).name : 'this trip'}? Their gear, flights, 1-1, and private messages here are deleted. This can't be undone.`)) return;
    s.busy = true; s.error = '';
    try{ await TripData.adminRemoveMember(memberId); }
    finally{ s.busy = false; }
    s.adminPeople = await TripData.adminTripPeople(s.adminEdit);
    s.adminTrips = await TripData.adminTrips();
    if(s.trip && t && s.trip.id === t.id && s.members) s.members = s.members.filter(m => m.id !== memberId);
    s.notice = `${esc(p.name)} was removed.`;
    render();
  }

  // ---------- Sections, from Manage trips ----------
  function adminSections(id){
    if(!s.adminTrips.some(t => t.id === id)) return;
    s.error = ''; s.notice = '';
    s.adminEdit = id; s.adminPanel = 'sections';
    render();
    const el = document.getElementById('sec-oneOnOne');
    if(el) el.focus();
  }
  async function adminSaveSections(){
    if(s.busy) return;
    const id = s.adminEdit;
    s.busy = true;
    let off;
    try{ off = await TripData.setTripFeatures(id, readSections()); }
    finally{ s.busy = false; }
    if(s.trip && s.trip.id === id) s.trip.features = off && Object.keys(off).length ? off : null;
    s.notice = sectionsNotice(off);
    s.adminEdit = null; s.adminPanel = null;
    await loadAdmin();
    render();
    window.scrollTo({ top:0 });
  }

  // Open a trip you've joined and pick a participant to view it as.
  async function adminPreview(tripId){
    await switchTrip(tripId);
    if(s.step === 'in' && s.me) openPreview();
  }

  // Keep what's typed in the form, so re-drawing it doesn't lose anything.
  function readDraft(ev){
    const d = s.adminDraft || (s.adminDraft = {});
    const read = (id, key) => { const el = document.getElementById(id); if(el) d[key] = el.value.trim(); };
    read('admExp', 'expeditionId'); read('admStarts', 'starts'); read('admEnds', 'ends');
    read('admCode', 'code'); read('admStaffCode', 'staffCode'); read('admTripTitle', 'name'); read('admTripWhere', 'location');
    // Once someone types their own code, stop replacing it automatically.
    if(ev && ev.target && (ev.target.id === 'admCode' || ev.target.id === 'admStaffCode')) d.autoCodes = false;
    return d;
  }
  function adminEdit(id){
    s.error = ''; s.notice = '';
    s.adminEdit = id; s.adminPanel = 'codes';
    if(id === 'new') s.adminDraft = { expeditionId:'', starts:'', ends:'', code:'', staffCode:'', name:'', location:'' };
    else {
      const t = s.adminTrips.find(x => x.id === id);
      if(!t){ s.adminEdit = null; render(); return; }
      const fb = t.fallback || {};
      s.adminDraft = { expeditionId:t.expeditionId, starts:t.starts || '', ends:t.ends || '', code:t.code, staffCode:t.staffCode,
        name:fb.name || '', location:fb.location || '' };
    }
    render();
    const first = document.getElementById(id === 'new' ? 'admExp' : 'admCode');
    if(first) first.focus();
  }
  function adminCancel(){
    if(s.photoPick) URL.revokeObjectURL(s.photoPick.url);
    s.adminEdit = null; s.adminPanel = null; s.adminDraft = null; s.gearDraft = null;
    s.photoPick = null; s.photoCredit = null; s.error = '';
    render();
  }
  function adminPickExpedition(){
    const d = readDraft();
    const exp = (expeditionList || []).find(e => e.id === d.expeditionId);
    if(exp || d.expeditionId === CUSTOM){
      d.code = newCode(d, false);
      d.staffCode = newCode(d, true);
      d.autoCodes = true;
      if(exp && exp.endsBy) d.ends = exp.endsBy;
    }
    render();
    const el = document.getElementById(d.expeditionId === CUSTOM ? 'admTripTitle' : 'admStarts');
    if(el && d.expeditionId) el.focus();
  }
  // A typed-in trip got its name: make the codes match it, unless they were typed by hand.
  function adminNameChanged(){
    const d = readDraft();
    if(s.adminEdit !== 'new' || !d.autoCodes) return;
    d.code = newCode(d, false);
    d.staffCode = newCode(d, true);
    const a = document.getElementById('admCode'), b = document.getElementById('admStaffCode');
    if(a) a.value = d.code;
    if(b) b.value = d.staffCode;
  }
  function adminNewCode(staff){
    const d = readDraft();
    if(staff) d.staffCode = newCode(d, true);
    else d.code = newCode(d, false);
    render();
  }
  async function adminAdd(){
    const email = val('admEmail');
    s.adminError = ''; s.notice = '';
    if(!/^\S+@\S+\.\S+$/.test(email)){ s.adminError = email ? 'Check the email address.' : 'Add their email.'; render(); return; }
    try{ s.admins = await TripData.adminAdd(email); }
    catch(e){ console.error(e); s.adminError = friendly(e); render(); return; }
    s.notice = `${esc(email)} is now an admin.`;
    render();
    window.scrollTo({ top:0 });
  }
  async function adminRemove(userId){
    const a = s.admins.find(x => x.userId === userId);
    if(!a || !confirm(`Remove ${a.email} as an admin? They keep their account and any trips they're on.`)) return;
    s.adminError = ''; s.notice = '';
    try{ s.admins = await TripData.adminRemove(userId); }
    catch(e){ console.error(e); s.adminError = friendly(e); render(); return; }
    s.notice = `${esc(a.email)} is no longer an admin.`;
    render();
    window.scrollTo({ top:0 });
  }
  async function adminSave(){
    if(s.busy) return;
    const d = readDraft();
    const isNew = s.adminEdit === 'new';
    const code = TripData.normal(d.code), staffCode = TripData.normal(d.staffCode);
    const exp = (expeditionList || []).find(e => e.id === d.expeditionId);
    const before = isNew ? null : s.adminTrips.find(t => t.id === s.adminEdit);
    const custom = isNew ? d.expeditionId === CUSTOM : !!before && isCustom(before);
    s.error = '';
    if(isNew && !exp && !custom) s.error = 'Pick an expedition, or choose “Not on the list”.';
    else if(custom && !d.name) s.error = 'Add the trip’s name.';
    else if(!d.starts) s.error = 'Add the first day.';
    else if(d.ends && d.ends < d.starts) s.error = 'The last day is before the first day.';
    else if(!code || !staffCode) s.error = 'Add both codes, or click New.';
    else if(!goodCode(code) || !goodCode(staffCode)) s.error = 'Codes need at least 8 characters, including a number, so they’re hard to guess.';
    else if(code === staffCode) s.error = 'The participant and staff codes must be different.';
    if(s.error){ render(); return; }
    // Typed-in trips show these on their page, with the dates written out from the two days.
    const typed = custom ? { name:d.name, location:d.location || '', when:tripDates(d) } : {};
    s.busy = true;
    render();
    try{
      if(isNew && custom){
        await TripData.adminAddTrip(Object.assign({ expeditionId:'', code, staffCode, starts:d.starts, ends:d.ends }, typed));
      } else if(isNew){
        await TripData.adminAddTrip({ expeditionId:exp.id, code, staffCode, starts:d.starts, ends:d.ends,
          name:exp.name, location:exp.location, when:exp.when });
      } else {
        await TripData.adminUpdateTrip(Object.assign({ id:s.adminEdit, code, staffCode, starts:d.starts, ends:d.ends }, typed));
      }
    } finally { s.busy = false; }
    const changed = before && (before.code !== code || before.staffCode !== staffCode);
    s.notice = isNew ? `Trip added. Send ${esc(code)} to participants and ${esc(staffCode)} to staff.`
      : changed ? 'Saved. The new codes work now, and the old ones don’t.' : 'Saved.';
    s.adminEdit = null; s.adminDraft = null;
    await loadAdmin();
    render();
    window.scrollTo({ top:0 });
  }

  // ---------- Actions ----------
  function authMode(mode){
    s.authMode = mode;
    s.error = ''; s.notice = '';
    render();
    const el = document.getElementById(mode === 'newpassword' ? 'authPassword' : 'authEmail');
    if(el) el.focus();
  }
  async function authSubmit(){
    if(s.busy) return;
    const mode = s.authMode;
    const email = val('authEmail');
    const pw = document.getElementById('authPassword');
    const password = pw ? pw.value : '';
    if(mode !== 'newpassword') s.email = email;
    s.error = ''; s.notice = '';
    if(mode !== 'newpassword' && !/^\S+@\S+\.\S+$/.test(email)) s.error = email ? 'Check the email address.' : 'Add your email.';
    else if(mode !== 'reset' && !password) s.error = 'Add your password.';
    else if((mode === 'signup' || mode === 'newpassword') && password.length < 8) s.error = 'Use at least 8 characters.';
    if(s.error){ render(); return; }
    s.busy = true;
    render();
    try{
      if(mode === 'signin') await TripData.signIn(email, password);
      else if(mode === 'signup'){
        const result = await TripData.signUp(email, password);
        if(result.confirm){
          s.busy = false; s.authMode = 'signin';
          s.notice = 'Check your email to confirm, then sign in here.';
          render();
          return;
        }
      }
      else if(mode === 'reset'){
        await TripData.sendReset(email);
        s.busy = false; s.authMode = 'signin';
        s.notice = 'If that email has an account, a link is on its way. It can take a few minutes.';
        render();
        return;
      }
      else await TripData.setPassword(password);
      s.busy = false; s.authMode = 'signin';
      if(mode === 'newpassword') s.notice = 'Password saved.';
      await resume();
      render();
      focusHeading(document.getElementById('screen-trip'));
      if(s.step === 'code' && s.pendingCode) await join();
    }catch(e){
      console.error(e);
      s.busy = false;
      s.error = friendly(e);
      render();
    }
  }
  async function join(){
    const code = val('tripCode');
    s.pendingCode = code;
    let found = null;
    try{ found = await TripData.findCode(code); }
    catch(e){ console.error(e); s.error = friendly(e); render(); return; }
    if(!found){
      s.error = code ? "That code didn't work. Check the message from your Venture Fellows." : 'Enter your trip code.';
      render();
      const input = document.getElementById('tripCode');
      if(input) input.focus();
      return;
    }
    s.error = '';
    s.trip = found.trip; s.role = found.role; s.code = TripData.normal(code);
    s.step = 'profile';
    render();
    focusHeading(document.getElementById('screen-trip'));
  }
  async function createProfile(){
    const name = val('tripName');
    if(!name){ s.error = 'Add your name.'; render(); return; }
    const staff = s.role === 'staff';
    const booking = staff ? val('tripBooking') : '';
    if(booking && !safeUrl(booking)){ s.error = 'The booking link should start with https://'; render(); return; }
    const member = { name, about:val('tripAbout'), joinedAt:new Date().toISOString(),
      role:staff ? (val('tripRole') || 'vf') : 'participant' };
    if(staff) member.bookingUrl = booking;
    else member.gear = {};
    if(s.busy) return;
    s.busy = true;
    let memberId = null;
    try{ memberId = await TripData.joinTrip(s.code, member); }
    finally{ s.busy = false; }
    if(!memberId){ s.error = "That code didn't work. Go back and check it."; render(); return; }
    writeSession({ code:s.code, memberId });
    await resume();
    s.view = 'home'; s.error = '';
    render();
    window.scrollTo({ top:0 });
    focusHeading(document.getElementById('screen-trip'));
  }
  function startOver(){
    s.step = 'code'; s.trip = null; s.role = null; s.code = null; s.error = '';
    render();
  }
  async function signOut(){
    const message = TripData.isDemo
      ? 'Sign out? You can come back as anyone in the demo.'
      : 'Sign out on this device?';
    if(!confirm(message)) return;
    if(TripData.needsAuth){ try{ await TripData.signOut(); }catch(e){ console.error(e); } }
    writeSession(null);
    s = freshState();
    applyGearList();  // back to the estimates
    if(TripData.needsAuth){ s.step = 'signin'; s.checked = true; }
    refreshLinks();
    buildTabs();
    render();
    window.scrollTo({ top:0 });
  }
  async function demoAs(memberId){
    const person = DEMO_PEOPLE.find(p => p.id === memberId);
    if(!person) return;
    writeSession({ code:person.code, memberId });
    s = freshState();
    refreshLinks();
    buildTabs();
    await open('home');
    window.scrollTo({ top:0 });
  }
  function resetDemo(){
    if(!confirm('Reset the demo? This brings back the sample people and removes anything you added.')) return;
    TripData.reset();
    writeSession(null);
    s = freshState();
    refreshLinks();
    buildTabs();
    render();
    window.scrollTo({ top:0 });
  }
  function editProfile(){ s.editing = true; s.error = ''; render(); const el = document.getElementById('editName'); if(el) el.focus(); }
  function cancelEdit(){ s.editing = false; s.error = ''; render(); }
  async function saveProfile(){
    const name = val('editName');
    if(!name){ s.error = 'Add your name.'; render(); return; }
    s.me.name = name;
    s.me.about = val('editAbout');
    if(isStaff(s.me) && s.me.role !== 'admin') s.me.role = val('editRole') || s.me.role;
    await TripData.saveMember(s.trip.id, s.me);
    await refresh();
    s.editing = false; s.error = '';
    render();
  }
  function toggle(memberId){
    s.open = s.open === memberId ? null : memberId;
    render();
  }
  function openMember(memberId){
    s.open = memberId;
    go('gear');
  }
  function msgTab(tab){
    s.msgTab = tab;
    if(tab === 'board') s.thread = null;
    render();
  }
  function openThread(memberId){
    s.msgTab = 'private';
    s.thread = memberId;
    go('messages');
  }
  async function post(kind){
    const id = kind === 'board' ? 'boardText' : 'privateText';
    const text = val(id);
    if(!text) return;
    const thread = kind === 'board' ? null : (isStaff(s.me) ? s.thread : s.me.id);
    const anonBox = document.getElementById('boardAnon');
    const anonymous = kind === 'board' && s.me.role === 'participant' && !!(anonBox && anonBox.checked);
    await TripData.postMessage(s.trip.id, { id:TripData.newId('x'), at:new Date().toISOString(),
      authorId:s.me.id, authorName:s.me.name, authorRole:s.me.role, text, thread, anonymous });
    await refresh();
    render();
  }
  function demoBooking(memberId){
    const who = s.members.find(m => m.id === memberId);
    const name = who ? who.name : 'their';
    s.notice = `In the real site, this opens ${esc(name)}'s Calendly or Google booking page. Then come back and add the time below.`;
    render();
    window.scrollTo({ top:0 });
  }
  async function saveBooking(){
    const withId = val('bookWith');
    const when = val('bookWhen');
    const who = s.members.find(m => m.id === withId);
    if(!who || !when){ s.error = 'Pick who and when.'; render(); return; }
    s.me.oneOnOne = { withId, withName:who.name, when };
    s.error = '';
    await TripData.saveMember(s.trip.id, s.me);
    await refresh();
    render();
  }
  async function clearBooking(){
    if(!confirm('Clear your 1-1 time? If you booked through a calendar link, cancel it there too.')) return;
    delete s.me.oneOnOne;
    await TripData.saveMember(s.trip.id, s.me);
    await refresh();
    render();
  }
  async function saveBookingLink(){
    const link = val('myBooking');
    if(link && !safeUrl(link)){ s.error = 'The link should start with https://'; render(); return; }
    s.me.bookingUrl = link;
    s.error = '';
    await TripData.saveMember(s.trip.id, s.me);
    await refresh();
    s.notice = link ? 'Booking link saved.' : 'Booking link removed.';
    render();
  }
  function editInfo(){ s.infoEdit = true; s.error = ''; render(); const el = document.getElementById('info-meetPlace'); if(el) el.focus(); }
  function cancelInfo(){ s.infoEdit = false; s.error = ''; render(); }
  async function saveInfo(){
    if(s.busy) return;
    const info = {};
    INFO_FIELDS.forEach(([key]) => { info[key] = val('info-' + key); });
    info.notes = val('info-notes');
    s.busy = true;
    try{ s.trip.info = await TripData.setTripInfo(s.trip.id, info, s.me.name); }
    finally{ s.busy = false; }
    s.infoEdit = false; s.error = '';
    s.notice = 'Trip info saved. Everyone on the trip can see it.';
    render();
    window.scrollTo({ top:0 });
  }
  function editTravel(){ s.travelEdit = true; s.error = ''; render(); const el = document.getElementById('arrFlight'); if(el) el.focus(); }
  function cancelTravel(){ s.travelEdit = false; s.error = ''; render(); }
  async function saveTravel(){
    if(s.busy) return;
    const leg = p => {
      const l = { flight:val(p + 'Flight'), airport:val(p + 'Airport'), date:val(p + 'Date'), time:val(p + 'Time') };
      Object.keys(l).forEach(k => { if(!l[k]) delete l[k]; });
      return l;
    };
    const travel = { arrive:leg('arr'), depart:leg('dep') };
    if(legEmpty(travel.arrive) && legEmpty(travel.depart)){ s.error = 'Add at least one flight.'; render(); return; }
    if(travel.arrive.date && travel.depart.date && travel.depart.date < travel.arrive.date){ s.error = 'Your flight home is before you arrive.'; render(); return; }
    const box = document.getElementById('travelShare');
    s.me.travel = travel;
    s.me.travelShared = !!(box && box.checked);
    s.busy = true;
    try{ await TripData.saveMember(s.trip.id, s.me); }
    finally{ s.busy = false; }
    await refresh();
    s.travelEdit = false; s.error = '';
    s.notice = s.me.travelShared ? 'Flights saved. Your crew and staff can see them.' : 'Flights saved. Only staff can see them.';
    render();
    window.scrollTo({ top:0 });
  }
  async function removeTravel(){
    if(s.busy || !confirm('Remove your flights? Staff and crew will stop seeing them.')) return;
    s.me.travel = null;
    s.me.travelShared = false;
    s.busy = true;
    try{ await TripData.saveMember(s.trip.id, s.me); }
    finally{ s.busy = false; }
    await refresh();
    s.travelEdit = false; s.error = '';
    s.notice = 'Flights removed.';
    render();
  }
  function openManage(id){
    s.manage = id; s.error = ''; s.notice = '';
    render();
    const el = document.getElementById('mgName');
    if(el) el.focus();
  }
  function cancelManage(){ s.manage = null; s.error = ''; render(); }
  async function saveManage(id){
    if(s.busy) return;
    const m = s.members.find(x => x.id === id);
    if(!m) return;
    const name = val('mgName');
    if(!name){ s.error = 'Add a name.'; render(); return; }
    const box = document.getElementById('mgRole');
    const role = box ? box.value : m.role;
    if(role !== m.role && role !== 'participant' &&
      !confirm(`Make ${m.name} a ${ROLE_LABEL[role]}? They'll see everyone's gear, flights, and private messages on this trip.`)) return;
    s.busy = true;
    try{ await TripData.manageUpdate(s.trip.id, id, { name, about:val('mgAbout'), role:role !== m.role ? role : null }); }
    finally{ s.busy = false; }
    s.manage = null; s.error = '';
    await refresh();
    s.notice = role !== m.role ? `${esc(name)} is now a ${esc(ROLE_LABEL[role])}.` : `Saved ${esc(name)}'s profile.`;
    render();
  }
  async function manageRemove(id){
    const m = s.members.find(x => x.id === id);
    if(!m || s.busy) return;
    if(!confirm(`Remove ${m.name} from this trip? Their gear list, flights, 1-1, and private messages are deleted. Board posts stay. They can rejoin with the code.`)) return;
    s.busy = true;
    try{ await TripData.manageRemove(s.trip.id, id); }
    finally{ s.busy = false; }
    s.manage = null; s.error = ''; s.open = null;
    if(s.thread === id) s.thread = null;
    await refresh();
    s.notice = `${esc(m.name)} was removed from the trip.`;
    render();
    window.scrollTo({ top:0 });
  }
  function editMessage(id){
    s.editMsg = id; s.notice = '';
    render();
    const el = document.getElementById('editMsgText');
    if(el){ el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  }
  async function saveMessage(id){
    if(s.busy) return;
    const text = val('editMsgText');
    if(!text){ await deleteMessage(id); return; }
    s.busy = true;
    try{ await TripData.editMessage(s.trip.id, id, text); }
    finally{ s.busy = false; }
    s.editMsg = null;
    await refresh();
    render();
  }
  async function deleteMessage(id){
    const msg = s.messages.find(x => x.id === id);
    const theirs = msg && s.me && msg.authorId !== s.me.id;
    if(s.busy || !confirm(theirs ? `Delete ${msg.authorName}'s message? Nobody will see it anymore.` : 'Delete this message? Nobody will see it anymore.')) return;
    s.busy = true;
    try{ await TripData.deleteMessage(s.trip.id, id); }
    finally{ s.busy = false; }
    s.editMsg = null;
    await refresh();
    s.notice = 'Message deleted.';
    render();
  }
  // Tab-separated, so it pastes into a spreadsheet as columns.
  function copyTravel(){
    const cell = v => String(v || '').replace(/[\t\r\n]+/g, ' ');
    const legCells = l => { l = l || {}; return [l.date, timeText(l.time), l.flight, l.airport]; };
    const lines = [['Name', 'Role', 'Arrive date', 'Arrive time', 'Arrive flight', 'Arrive airport',
      'Home date', 'Home time', 'Home flight', 'Home airport', 'Shared with crew']];
    s.members.forEach(m => {
      const t = m.travel || {};
      lines.push([m.name, ROLE_LABEL[m.role], ...legCells(t.arrive), ...legCells(t.depart), m.travelShared ? 'Yes' : 'No']);
    });
    const text = lines.map(row => row.map(cell).join('\t')).join('\n');
    const finish = ok => { s.notice = ok ? 'Copied. Paste it into a spreadsheet.' : "Couldn't copy here. Try another browser."; render(); window.scrollTo({ top:0 }); };
    if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => finish(true), () => finish(false));
    else finish(false);
  }
  function copy(text, done){
    const finish = ok => { s.notice = ok ? esc(done) : `Copy this: ${esc(text)}`; render(); };
    if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => finish(true), () => finish(false));
    else finish(false);
  }

  // ---------- Hooks from the rest of the site ----------
  // The expedition list finished loading.
  function dataReady(){
    applyGearList();
    if(document.getElementById('screen-trip').classList.contains('active')) render();
  }
  // Links into the trip area from the public site.
  function refreshLinks(){
    const joined = hasSession();
    const heroTab = document.getElementById('heroTripTab');
    if(heroTab) heroTab.textContent = joined ? 'My expedition' : 'Trip code';
    const back = document.getElementById('backToTrip');
    if(back) back.style.display = joined ? '' : 'none';
    const heroBtn = document.getElementById('heroTripBtn');
    if(heroBtn) heroBtn.textContent = joined ? 'Open my trip' : 'Log into your trip';
  }
  function tabHtml(){
    return hasSession() ? `<button class="cat-tab" data-section="trip" onclick="MyTrip.open()">My expedition</button>` : '';
  }
  // Links like …/#trip or …/#trip=PATAGONIA. The demo also has personal links: …/#trip=PATAGONIA&me=m-abc.
  // Board emails link to …/#trip&open=<trip id>&view=messages.
  async function fromLink(){
    const hash = location.hash || '';
    if(!hash.startsWith('#trip')) return false;
    const params = new URLSearchParams(hash.slice(1));
    const code = params.get('trip');
    const me = params.get('me');
    const openTrip = params.get('open'), view = params.get('view');
    history.replaceState(null, '', location.pathname + location.search);
    if(openTrip && !TripData.isDemo) writeSession({ tripId:openTrip });
    if(code && me && TripData.isDemo){
      const found = await TripData.findCode(code);
      const members = found ? await TripData.listMembers(found.trip.id) : [];
      if(found && members.some(m => m.id === me)){
        writeSession({ code:TripData.normal(code), memberId:me });
        s = freshState();
      }
    } else if(code && !hasSession()){
      s.pendingCode = code;
    }
    refreshLinks();
    buildTabs();
    if(view === 'messages') s.msgTab = 'board';
    await open(view === 'messages' ? 'messages' : undefined);
    if(s.step === 'code' && s.pendingCode) await join();
    return true;
  }
  // Coming back from an emailed link (password reset, or email confirmation if that's turned on).
  async function fromAuthLink(){
    const hash = location.hash || '';
    if(!TripData.needsAuth || !/(access_token|error_description)=/.test(hash)) return false;
    const params = new URLSearchParams(hash.slice(1));
    try{ await TripData.user(); }catch(e){ console.error(e); }  // lets Supabase read the link
    history.replaceState(null, '', location.pathname + location.search);
    if(params.get('error_description')){
      s.step = 'signin'; s.checked = true; s.authMode = 'reset';
      s.error = 'That link expired or was already used. Send yourself a new one.';
    } else if(params.get('type') === 'recovery'){
      s.step = 'signin'; s.checked = true; s.authMode = 'newpassword';
    }
    await open();
    return true;
  }
  async function init(){
    refreshLinks();
    if(await fromAuthLink()) return;
    fromLink();
  }

  // Anything that talks to the server shows a plain message if it fails, instead of doing nothing.
  const guard = fn => async (...args) => {
    try{ return await fn(...args); }
    catch(e){
      console.error(e);
      s.busy = false;
      if(s.step === 'in'){ s.error = ''; s.notice = esc(friendly(e)); }
      else s.error = friendly(e);
      render();
    }
  };

  // Anything that changes the trip is refused while viewing as a participant (ro).
  return { init, open, go, authMode, authSubmit, join:guard(join), createProfile:guard(createProfile), startOver, signOut,
    demoAs:guard(demoAs), resetDemo, editProfile:ro(editProfile), cancelEdit, saveProfile:ro(guard(saveProfile)),
    toggle, openMember, checkItem:ro(guard(checkItem)), openFix, saveFix:ro(guard(saveFix)), markAllOk:ro(guard(markAllOk)), saveReviewNote:ro(guard(saveReviewNote)), msgTab, openThread, post:ro(guard(post)), demoBooking:ro(demoBooking),
    saveBooking:ro(guard(saveBooking)), clearBooking:ro(guard(clearBooking)), saveBookingLink:ro(guard(saveBookingLink)),
    copy, dataReady, usePackingPreset, setRental:ro(guard(setRental)), restoreNav:guard(restoreNav),
    setBoardEmails:ro(guard(setBoardEmails)), adminPeople:guard(adminPeople), adminDeleteTrip:guard(adminDeleteTrip), adminRemovePerson:guard(adminRemovePerson), openDashboard:guard(openDashboard), closeDashboard, togglePacked:ro(togglePacked), savePacked:ro(guard(savePacked)), removePacked:ro(guard(removePacked)),
    editTripGear, tripGearSearch, shopTripGear,
    pickTripGear:ro(guard(pickTripGear)), saveTypedGear:ro(guard(saveTypedGear)), removeTripGear:ro(guard(removeTripGear)),
    useShopItem:guard(useShopItem), copyKit:ro(guard(copyKit)), refreshLinks, tabHtml, hasSession,
    editInfo:ro(editInfo), cancelInfo, saveInfo:ro(guard(saveInfo)), editTravel:ro(editTravel), cancelTravel,
    saveTravel:ro(guard(saveTravel)), copyTravel,
    removeTravel:ro(guard(removeTravel)), editMessage:ro(editMessage), saveMessage:ro(guard(saveMessage)), deleteMessage:ro(guard(deleteMessage)),
    openManage:ro(openManage), cancelManage, saveManage:ro(guard(saveManage)), manageRemove:ro(guard(manageRemove)),
    readOnly, openPreview, closePreviewPick, previewAs:guard(previewAs), exitPreview:guard(exitPreview), adminPreview:guard(adminPreview),
    adminPhoto, pickPhoto, photoCredit, adminSavePhoto:guard(adminSavePhoto), adminClearPhoto:guard(adminClearPhoto),
    uploadGearPhoto:ro(guard(uploadGearPhoto)), removeGearPhoto:ro(guard(removeGearPhoto)),
    saveSections:guard(saveSections), adminSections, adminSaveSections:guard(adminSaveSections),
    adminGear, readGearDraft, adminSaveGear:guard(adminSaveGear), adminClearGear:guard(adminClearGear),
    openAdmin:guard(openAdmin), leaveAdmin:guard(leaveAdmin), joinWithCode, adminEdit, adminCancel,
    adminPickExpedition, adminNameChanged, adminNewCode, adminSave:guard(adminSave), readDraft,
    adminAdd, adminRemove, adminJoin:guard(adminJoin), adminJoinAll:guard(adminJoinAll), adminLeave:guard(adminLeave),
    openTrips:guard(openTrips), closeTrips, switchTrip:guard(switchTrip) };
})();
