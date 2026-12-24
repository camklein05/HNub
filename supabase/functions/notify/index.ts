// HNub "notify" Edge Function: sends push notifications to members' phones.
// The app calls it after something happens (new announcement, form, poll, ...).
// It reads the real record from the database and decides who to tell, so callers
// can't send arbitrary text. Each notification is sent only once (push_log).
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_SECRET_KEY") ||
  (() => { try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); return k.default || Object.values(k)[0]; } catch { return ""; } })();
if (!SERVICE_KEY) console.error("HNub notify: no service key found in this function's environment");
const db = createClient(Deno.env.get("SUPABASE_URL")!, SERVICE_KEY as string, {
  auth: { persistSession: false },
});
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "content-type": "application/json" } });

// VAPID keys are created on first use and kept in a locked table (never sent to the app).
async function vapid() {
  let { data } = await db.from("push_config").select("public_key, private_key").eq("id", 1).maybeSingle();
  if (!data || !data.public_key) {
    const k = webpush.generateVAPIDKeys();
    if (!data) await db.from("push_config").insert({ id: 1, public_key: k.publicKey, private_key: k.privateKey });
    else await db.from("push_config").update({ public_key: k.publicKey, private_key: k.privateKey }).eq("id", 1).eq("public_key", "");
    ({ data } = await db.from("push_config").select("public_key, private_key").eq("id", 1).single());
  }
  return data!;
}

const KIND: Record<string, string> = { absent: "can't make it", late: "arriving late", early: "leaving early" };
const fmtDay = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const first = (n?: string | null) => (n || "Someone").split(" ")[0];
const titleCase = (t: string) => String(t || "").replace(/(^|[\s\-\/(])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase());
const hm = (t: string) => { const [h, m] = String(t).split(":").map(Number); return h * 60 + (m || 0); };
const fmtT = (t: string) => { const [h, m] = String(t).split(":").map(Number); return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""} ${h < 12 ? "AM" : "PM"}`; };
function chicagoNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, mins: Number(p.hour) * 60 + Number(p.minute) };
}
const addDay = (d: string, n: number) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const isReh = (e: { type?: string; title?: string }) => e.type === "rehearsal" || /rehearsal/i.test(e.title || "");
// members expected at an event: everyone except people with an approved "can't make it"
async function expected(eventId: string) {
  const ids = await memberIds(["active"]);
  const { data: out } = await db.from("conflicts").select("user_id").eq("event_id", eventId).eq("kind", "absent").eq("status", "approved");
  const skip = new Set((out || []).map(c => c.user_id));
  return ids.filter(i => !skip.has(i));
}

// ids of people on the members list (removed members are left out).
// Statuses: active, abroad, inactive, alumni. By default only Active members are notified.
// Abroad and alumni only hear about things marked for them; Inactive members never get anything.
async function memberIds(statuses: string[] = ["active"]) {
  const { data: al } = await db.from("allowed").select("*");
  const emails = (al || []).filter(a => statuses.includes(a.status || "active")).map(a => a.email);
  if (!emails.length) return [];
  const { data: pr } = await db.from("profiles").select("id").in("email", emails);
  return (pr || []).map(p => p.id as string);
}

// who a form / poll / election / announcement / event is for
const audience = (r: { abroad?: boolean; alumni?: boolean }, alumniOk = true) =>
  memberIds(["active", ...(r.abroad ? ["abroad"] : []), ...(r.alumni && alumniOk ? ["alumni"] : [])]);

async function sendTo(userIds: string[] | "all", msg: { title: string; body: string; url: string; tag?: string; actions?: { action: string; title: string }[]; answer?: unknown; sticky?: boolean }, except?: string) {
  const keys = await vapid();
  webpush.setVapidDetails("mailto:cameron.r.klein@vanderbilt.edu", keys.public_key, keys.private_key);
  if (userIds === "all") userIds = await memberIds();
  if (!userIds.length) return 0;
  const q = db.from("push_subs").select("endpoint, p256dh, auth, user_id").in("user_id", userIds);
  const { data: subs } = await q;
  let sent = 0;
  await Promise.all((subs || []).filter(s => s.user_id !== except).map(async s => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 60 * 60 * 24 });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from("push_subs").delete().eq("endpoint", s.endpoint);
    }
  }));
  return sent;
}

async function once(key: string) { // true the first time a key is seen
  const { error } = await db.from("push_log").insert({ key });
  return !error;
}

// ---------- Fun Wheel ----------
// "away" tasks can be done from anywhere; "campus" tasks need everyone in Nashville.
// During the break dates set in Practice → Break settings, only "away" tasks are used.
const TASKS: { t: string; campus?: boolean }[] = [
  { t: "Text the GC a genuine, specific compliment about {other}." },
  { t: "Secretly film yourself complimenting a stranger on campus and send it to the GC.", campus: true },
  { t: "Send the GC 10 seconds of you singing the song that's been stuck in your head." },
  { t: "Hype up {other} in the GC with three things you love about them." },
  { t: "Send the GC your favorite photo of you and {other}." },
  { t: "Write {other} a handwritten note and leave it somewhere they'll find it.", campus: true },
  { t: "Bring {other} a snack or a coffee before the next rehearsal.", campus: true },
  { t: "Share your favorite HN memory in the GC." },
  { t: "Post an HN throwback photo in the GC." },
  { t: "Send the GC a song you think everyone needs to hear, and say why." },
  { t: "Compliment {other}'s singing in the GC. Be specific!" },
  { t: "Send the GC a 10-second video of your best riff." },
  { t: "Leave a kind sticky note somewhere on campus and send a pic to the GC.", campus: true },
  { t: "Send the GC a selfie with something that made you smile today." },
  { t: "Send {other} a voice memo of you singing them a made-up song about how great they are." },
  { t: "Tell the GC one thing {other} does that makes HN better." },
  { t: "FaceTime or call {other} for 5 minutes just to catch up." },
  { t: "Text {other} a song that reminds you of them, and tell them why." },
  { t: "Send the GC a photo of where you are right now." },
  { t: "Send the GC a 15-second hype video for the first rehearsal back." },
  { t: "Teach a family member, roommate or pet 5 seconds of an HN song and send the video to the GC." },
  { t: "Send the GC a pic of the best thing you've eaten this week." },
  { t: "Sing your part of an HN song for 15 seconds wherever you are and send it to the GC." },
];
const chicagoDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
async function onBreak(day: string) {
  const { data: c } = await db.from("practice_config").select("starts, ends").eq("id", 1).maybeSingle();
  return !!(c && c.starts && c.ends && day >= c.starts && day <= c.ends);
}
async function funPick() {
  const day = chicagoDay();
  const got = await db.from("fun_days").select("*").eq("day", day).maybeSingle();
  if (got.data) return got.data;
  const ids = new Set(await memberIds(["active"]));
  const pr = ((await db.from("profiles").select("id, name")).data || []).filter(p => ids.has(p.id));
  if (!pr.length) return null;
  const { data: recent } = await db.from("fun_days").select("user_id, other_id, tpl").order("day", { ascending: false }).limit(Math.max(14, pr.length * 2));
  const rec = recent || [];
  // who does the task: skip people picked recently so everyone gets a turn
  const skipPeople = new Set(rec.slice(0, Math.max(0, Math.floor(pr.length * 0.7))).map(r => r.user_id));
  let pool = pr.filter(p => !skipPeople.has(p.id)); if (!pool.length) pool = pr;
  const who = pool[Math.floor(Math.random() * pool.length)];
  // who gets complimented: same idea, so it isn't the same person over and over
  const others = pr.filter(p => p.id !== who.id);
  const recentOthers = rec.map(r => r.other_id).filter(Boolean);
  const skipOthers = new Set(recentOthers.slice(0, Math.max(0, Math.floor(others.length * 0.7))));
  let oPool = others.filter(p => !skipOthers.has(p.id));
  if (!oPool.length) { // everyone was complimented recently: pick whoever was complimented longest ago
    const last = (id: string) => { const i = recentOthers.indexOf(id); return i < 0 ? Infinity : i; };
    const far = Math.max(...others.map(p => last(p.id)));
    oPool = others.filter(p => last(p.id) === far);
  }
  const other = oPool.length ? oPool[Math.floor(Math.random() * oPool.length)] : null;
  const away = await onBreak(day);
  const skipTasks = new Set(rec.slice(0, 8).map(r => r.tpl));
  let tasks = TASKS.map((x, i) => ({ ...x, i })).filter(x => (other || !x.t.includes("{other}")) && !(away && x.campus));
  const fresh = tasks.filter(x => !skipTasks.has(x.i)); if (fresh.length) tasks = fresh;
  const pick = tasks[Math.floor(Math.random() * tasks.length)];
  const task = pick.t.replace("{other}", other?.name || "someone in HN");
  await db.from("fun_days").upsert({ day, user_id: who.id, other_id: pick.t.includes("{other}") ? other?.id || null : null, task, tpl: pick.i }, { onConflict: "day", ignoreDuplicates: true });
  return (await db.from("fun_days").select("*").eq("day", day).single()).data;
}

async function idsWithTitles(titles: string[]) {
  const { data: al } = await db.from("allowed").select("email").in("title", titles);
  const emails = (al || []).map(a => a.email);
  if (!emails.length) return [];
  const { data: pr } = await db.from("profiles").select("id").in("email", emails);
  return (pr || []).map(p => p.id);
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const { kind, id } = body as { kind?: string; id?: string };
    if (kind === "key") return json({ publicKey: (await vapid()).public_key });

    const cronOk = async () => {
      const { data: cfg } = await db.from("push_config").select("cron_secret").eq("id", 1).maybeSingle();
      return !!cfg?.cron_secret && req.headers.get("x-cron-secret") === cfg.cron_secret;
    };

    // event reminders, checked every 10 minutes by the database's scheduler:
    // gigs and socials get one the evening before (8 PM), every event with a start time gets one an hour before
    if (kind === "reminders") {
      if (!(await cronOk())) return json({ error: "forbidden" }, 403);
      const now = chicagoNow(), tmrw = addDay(now.day, 1);
      const { data: evs } = await db.from("events").select("*").in("date", [now.day, tmrw]);
      let sent = 0;
      for (const e of evs || []) {
        const title = titleCase(e.title);
        if (!isReh(e) && e.date === tmrw && now.mins >= 20 * 60 && now.mins < 23 * 60 && await once("remind_eve:" + e.id))
          sent += await sendTo(await expected(e.id), { title: `Tomorrow: ${title}`, body: `${e.start_t ? fmtT(e.start_t) : "Time TBA"}${e.loc ? " · " + e.loc : ""}`, url: "#home", tag: "rem-" + e.id });
        if (e.date === now.day && e.start_t) {
          const until = hm(e.start_t) - now.mins;
          if (until > 0 && until <= 60 && await once("remind_hour:" + e.id))
            sent += await sendTo(await expected(e.id), { title: `${title} at ${fmtT(e.start_t)}`, body: e.loc ? `In ${e.loc}` : "Location TBA", url: "#home", tag: "rem-" + e.id });
        }
      }
      return json({ sent });
    }

    // every 2 hours (11 AM – 9 PM Nashville time) bug whoever got today's Fun Wheel task until they tap "I did it"
    if (kind === "fun_nag") {
      if (!(await cronOk())) return json({ error: "forbidden" }, 403);
      const hour = Number(new Date().toLocaleString("en-US", { timeZone: "America/Chicago", hour: "numeric", hour12: false }));
      if (![11, 13, 15, 17, 19, 21].includes(hour) && !body.force) return json({ skipped: "not a nag hour" });
      const day = chicagoDay();
      const { data: f } = await db.from("fun_days").select("*").eq("day", day).maybeSingle();
      if (!f?.user_id || f.done_at) return json({ skipped: f?.done_at ? "already done" : "no pick yet" });
      if (!(await memberIds(["active"])).includes(f.user_id)) return json({ skipped: "not active" });
      if (!body.force && !(await once(`fun_nag:${day}:${hour}`))) return json({ skipped: true });
      return json({ sent: await sendTo([f.user_id], { title: "Do your task soon! Seriously. Don't forget.", body: f.task, url: "#fun", tag: `fun-nag-${hour}` }) });
    }

    // Practice: the timer hit 30 minutes, so ask "R u still rehearsing?" (sent by the database every minute check)
    if (kind === "practice_check") {
      if (!(await cronOk())) return json({ error: "forbidden" }, 403);
      const { data: p } = await db.from("practice").select("*").eq("id", id).maybeSingle();
      if (!p || p.ended_at || !p.waiting_since) return json({ skipped: true });
      const { data: t } = await db.from("practice_tokens").select("token").eq("id", id).maybeSingle();
      const mins = Math.round((p.seconds || 0) / 60);
      return json({ sent: await sendTo([p.user_id], {
        title: "R u still rehearsing?",
        body: `Your timer is paused at ${mins >= 60 ? Math.floor(mins / 60) + " hr " + (mins % 60 ? (mins % 60) + " min" : "") : mins + " min"}. Yes keeps it going, No stops it.`.replace("  ", " "),
        url: "#practice", tag: "practice-" + id, sticky: true,
        actions: [{ action: "yes", title: "Yes" }, { action: "no", title: "No" }],
        answer: { id, token: t?.token },
      }) });
    }

    // Practice: "Yes" / "No" tapped right on the notification (no sign-in there, so it carries a one-time code)
    if (kind === "practice_answer") {
      const { data: t } = await db.from("practice_tokens").select("token").eq("id", id).maybeSingle();
      if (!t || !body.token || t.token !== body.token) return json({ error: "forbidden" }, 403);
      const { data: p } = await db.from("practice").select("*").eq("id", id).maybeSingle();
      if (!p || p.ended_at || !p.waiting_since) return json({ skipped: "already answered" });
      await db.from("practice_tokens").delete().eq("id", id);
      if (body.yes) await db.from("practice").update({ seg_start: new Date().toISOString(), waiting_since: null }).eq("id", id);
      else await db.from("practice").update({ ended_at: p.waiting_since, seg_start: null, waiting_since: null }).eq("id", id);
      return json({ ok: true, yes: !!body.yes });
    }

    // daily 9 AM Fun Wheel reminder, sent by the database's scheduler
    if (kind === "fun_daily") {
      if (!(await cronOk())) return json({ error: "forbidden" }, 403);
      const hour = Number(new Date().toLocaleString("en-US", { timeZone: "America/Chicago", hour: "numeric", hour12: false }));
      if (hour !== 9 && !body.force) return json({ skipped: "not 9 AM in Nashville" });
      await funPick();
      if (!(await once("fun_daily:" + chicagoDay()))) return json({ skipped: true });
      return json({ sent: await sendTo(await memberIds(["active"]), { title: "Today's Fun Wheel is ready", body: "Who's it going to land on? Open HNub to spin.", url: "#fun", tag: "fun" }) });
    }

    // who is calling? must be a signed-in member
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    const me = u?.user;
    if (!me) return json({ error: "not signed in" }, 401);
    const { data: member } = await db.from("allowed").select("email, title, is_officer").eq("email", (me.email || "").toLowerCase()).maybeSingle();
    if (!member) return json({ error: "not a member" }, 403);
    if (kind === "room" && !member.title && !member.is_officer) return json({ error: "board only" }, 403);

    if (kind === "fun_pick") return json({ fun: await funPick() });

    // the President can send themself a sample of the every-2-hours Fun Wheel nag
    if (kind === "nag_preview") {
      if (member.title !== "President") return json({ error: "President only" }, 403);
      const { data: f } = await db.from("fun_days").select("task").eq("day", chicagoDay()).maybeSingle();
      return json({ sent: await sendTo([me.id], { title: "Do your task soon! Seriously. Don't forget.", body: f?.task || "Text the GC and compliment someone.", url: "#fun", tag: "fun-nag-preview" }) });
    }

    if (kind === "test") {
      const n = await sendTo([me.id], { title: "HNub notifications are on", body: "You'll hear about announcements, events, rehearsal rooms, reminders, forms, polls, elections, conflicts and birthdays.", url: "#profile", tag: "test" });
      return json({ sent: n });
    }

    if (kind === "birthdays") {
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }); // YYYY-MM-DD
      const md = today.slice(5);
      if (!(await once("birthdays:" + today))) return json({ skipped: true });
      const { data: pr } = await db.from("profiles").select("id, name, birthday");
      const cur = new Set(await memberIds(["active", "abroad"]));
      const bday = (pr || []).filter(p => p.birthday === md && cur.has(p.id));
      const act = new Set(await memberIds());
      for (const p of bday) {
        if (act.has(p.id)) await sendTo([p.id], { title: `Happy birthday, ${first(p.name)}!`, body: "The whole group is celebrating you today. Open HNub for a surprise.", url: "#home", tag: "bday-me" });
        await sendTo("all", { title: `It's ${first(p.name)}'s birthday!`, body: `Wish ${p.name || "them"} a happy birthday today.`, url: "#home", tag: "bday-" + p.id }, p.id);
      }
      return json({ birthdays: bday.length });
    }

    if (!id) return json({ error: "missing id" }, 400);
    const tbl: Record<string, string> = { announcement: "announcements", form: "forms", poll: "polls", election: "elections", event: "events", room: "events", letter: "letters", conflict_request: "conflicts", conflict_decision: "conflicts" };
    const t = tbl[kind || ""];
    if (!t) return json({ error: "unknown kind" }, 400);
    const { data: r } = await db.from(t).select("*").eq("id", id).maybeSingle();
    if (!r) return json({ error: "not found" }, 404);

    if (kind === "room" && !r.loc) return json({ skipped: "no room" });
    const key = kind === "conflict_decision" ? `${kind}:${id}:${r.status}` : kind === "room" ? `room:${id}:${r.loc}` : `${kind}:${id}`;
    if (!(await once(key))) return json({ skipped: true });

    let sent = 0;
    if (kind === "announcement") sent = await sendTo(await audience(r), { title: "New announcement", body: r.title, url: "#home", tag: "ann-" + id }, me.id);
    if (kind === "form") sent = await sendTo(await audience(r, false), { title: `New form: ${r.title}`, body: r.due ? `Due ${fmtDay(r.due)}. Tap to fill it out.` : "Tap to fill it out.", url: "#forms" }, me.id);
    if (kind === "poll") sent = await sendTo(await audience(r, false), { title: `Find A Time: ${r.title}`, body: "Add your availability.", url: "#poll-" + id }, me.id);
    if (kind === "election") sent = await sendTo(await audience(r, false), { title: `Election: ${r.position}`, body: r.mode === "interest" ? "Sign up if you're interested." : "Video submissions are open.", url: "#elections" }, me.id);
    if (kind === "event") sent = await sendTo(await audience(r, ["gig", "social"].includes(r.type)), { title: `New event: ${r.title}`, body: `${fmtDay(r.date)}${r.loc ? " · " + r.loc : ""}`, url: "#home" }, me.id);
    if (kind === "letter") {
      const { data: w } = await db.from("profiles").select("name").eq("id", r.by).maybeSingle();
      const text = String(r.body || "").replace(/\s+/g, " ").trim();
      sent = await sendTo("all", { title: `💌 Good luck letter from ${first(w?.name)}`, body: (r.occasion ? `For ${r.occasion}: ` : "") + (text.length > 110 ? text.slice(0, 107) + "…" : text), url: "#home", tag: "letter-" + id }, r.by);
    }
    if (kind === "room") sent = await sendTo(await expected(id), { title: `${titleCase(r.title)} is in ${r.loc}`, body: `${fmtDay(r.date)}${r.start_t ? " at " + fmtT(r.start_t) : ""}`, url: "#home", tag: "room-" + id }, me.id);
    if (kind === "conflict_request") {
      const { data: who } = await db.from("profiles").select("name").eq("id", r.user_id).maybeSingle();
      const { data: ev } = await db.from("events").select("title, date").eq("id", r.event_id).maybeSingle();
      sent = await sendTo(await idsWithTitles(["President", "Vice President", "Music Director"]), { title: "New conflict request", body: `${who?.name || "A member"}: ${KIND[r.kind] || "conflict"}${ev ? ` for ${ev.title}, ${fmtDay(ev.date)}` : ""}`, url: "#conflicts" }, r.user_id);
    }
    if (kind === "conflict_decision" && r.status !== "pending") {
      const { data: ev } = await db.from("events").select("title, date").eq("id", r.event_id).maybeSingle();
      sent = await sendTo([r.user_id], { title: `Conflict ${r.status}`, body: ev ? `${ev.title}, ${fmtDay(ev.date)}` : "Open HNub for details.", url: "#conflicts" });
      if (r.decided_by) { // let the President double-check decisions made by someone else
        const prez = await idsWithTitles(["President"]);
        if (!prez.includes(r.decided_by)) {
          const { data: by } = await db.from("profiles").select("name").eq("id", r.decided_by).maybeSingle();
          const { data: who } = await db.from("profiles").select("name").eq("id", r.user_id).maybeSingle();
          sent += await sendTo(prez, { title: "Conflict decision to double-check", body: `${by?.name || "An officer"} ${r.status} ${who?.name || "a member"}'s request`, url: "#home" });
        }
      }
    }
    return json({ sent });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
