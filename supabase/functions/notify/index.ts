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

async function sendTo(userIds: string[] | "all", msg: { title: string; body: string; url: string; tag?: string }, except?: string) {
  const keys = await vapid();
  webpush.setVapidDetails("mailto:cameron.r.klein@vanderbilt.edu", keys.public_key, keys.private_key);
  let q = db.from("push_subs").select("endpoint, p256dh, auth, user_id");
  if (userIds !== "all") { if (!userIds.length) return 0; q = q.in("user_id", userIds); }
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
const TASKS = [
  "Text the GC a genuine, specific compliment about {other}.",
  "Secretly film yourself complimenting a stranger on campus and send it to the GC.",
  "Send the GC 10 seconds of you singing the song that's been stuck in your head.",
  "Hype up {other} in the GC with three things you love about them.",
  "Send the GC your favorite photo of you and {other}.",
  "Write {other} a handwritten note and leave it somewhere they'll find it.",
  "Bring {other} a snack or a coffee before the next rehearsal.",
  "Share your favorite HN memory in the GC.",
  "Post an HN throwback photo in the GC.",
  "Send the GC a song you think everyone needs to hear, and say why.",
  "Compliment {other}'s singing in the GC. Be specific!",
  "Send the GC a 10-second video of your best riff.",
  "Leave a kind sticky note somewhere on campus and send a pic to the GC.",
  "Send the GC a selfie with something that made you smile today.",
  "Send {other} a voice memo of you singing them a made-up song about how great they are.",
  "Tell the GC one thing {other} does that makes HN better.",
];
const chicagoDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
async function funPick() {
  const day = chicagoDay();
  const got = await db.from("fun_days").select("*").eq("day", day).maybeSingle();
  if (got.data) return got.data;
  const { data: pr } = await db.from("profiles").select("id, name");
  if (!pr || !pr.length) return null;
  const { data: recent } = await db.from("fun_days").select("user_id, tpl").order("day", { ascending: false }).limit(Math.max(10, pr.length));
  const skipPeople = new Set((recent || []).slice(0, Math.max(0, Math.floor(pr.length * 0.7))).map(r => r.user_id));
  let pool = pr.filter(p => !skipPeople.has(p.id)); if (!pool.length) pool = pr;
  const who = pool[Math.floor(Math.random() * pool.length)];
  const others = pr.filter(p => p.id !== who.id);
  const other = others.length ? others[Math.floor(Math.random() * others.length)] : null;
  const skipTasks = new Set((recent || []).slice(0, 8).map(r => r.tpl));
  let tasks = TASKS.map((t, i) => ({ t, i })).filter(x => other || !x.t.includes("{other}"));
  const fresh = tasks.filter(x => !skipTasks.has(x.i)); if (fresh.length) tasks = fresh;
  const pick = tasks[Math.floor(Math.random() * tasks.length)];
  const task = pick.t.replace("{other}", other?.name || "someone in HN");
  await db.from("fun_days").upsert({ day, user_id: who.id, other_id: other?.id || null, task, tpl: pick.i }, { onConflict: "day", ignoreDuplicates: true });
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

    // daily 9 AM Fun Wheel reminder, sent by the database's scheduler
    if (kind === "fun_daily") {
      const { data: cfg } = await db.from("push_config").select("cron_secret").eq("id", 1).maybeSingle();
      if (!cfg?.cron_secret || req.headers.get("x-cron-secret") !== cfg.cron_secret) return json({ error: "forbidden" }, 403);
      const hour = Number(new Date().toLocaleString("en-US", { timeZone: "America/Chicago", hour: "numeric", hour12: false }));
      if (hour !== 9 && !body.force) return json({ skipped: "not 9 AM in Nashville" });
      await funPick();
      if (!(await once("fun_daily:" + chicagoDay()))) return json({ skipped: true });
      return json({ sent: await sendTo("all", { title: "Today's Fun Wheel is ready", body: "Who's it going to land on? Open HNub to spin.", url: "#fun", tag: "fun" }) });
    }

    // who is calling? must be a signed-in member
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    const me = u?.user;
    if (!me) return json({ error: "not signed in" }, 401);
    const { data: member } = await db.from("allowed").select("email").eq("email", (me.email || "").toLowerCase()).maybeSingle();
    if (!member) return json({ error: "not a member" }, 403);

    if (kind === "fun_pick") return json({ fun: await funPick() });

    if (kind === "test") {
      const n = await sendTo([me.id], { title: "HNub notifications are on", body: "You'll hear about announcements, forms, polls, elections, conflicts and birthdays.", url: "#profile", tag: "test" });
      return json({ sent: n });
    }

    if (kind === "birthdays") {
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }); // YYYY-MM-DD
      const md = today.slice(5);
      if (!(await once("birthdays:" + today))) return json({ skipped: true });
      const { data: pr } = await db.from("profiles").select("id, name, birthday");
      const bday = (pr || []).filter(p => p.birthday === md);
      for (const p of bday) {
        await sendTo([p.id], { title: `Happy birthday, ${first(p.name)}!`, body: "The whole group is celebrating you today. Open HNub for a surprise.", url: "#home", tag: "bday-me" });
        await sendTo("all", { title: `It's ${first(p.name)}'s birthday!`, body: `Wish ${p.name || "them"} a happy birthday today.`, url: "#home", tag: "bday-" + p.id }, p.id);
      }
      return json({ birthdays: bday.length });
    }

    if (!id) return json({ error: "missing id" }, 400);
    const tbl: Record<string, string> = { announcement: "announcements", form: "forms", poll: "polls", election: "elections", event: "events", conflict_request: "conflicts", conflict_decision: "conflicts" };
    const t = tbl[kind || ""];
    if (!t) return json({ error: "unknown kind" }, 400);
    const { data: r } = await db.from(t).select("*").eq("id", id).maybeSingle();
    if (!r) return json({ error: "not found" }, 404);

    const key = kind === "conflict_decision" ? `${kind}:${id}:${r.status}` : `${kind}:${id}`;
    if (!(await once(key))) return json({ skipped: true });

    let sent = 0;
    if (kind === "announcement") sent = await sendTo("all", { title: "New announcement", body: r.title, url: "#home", tag: "ann-" + id }, me.id);
    if (kind === "form") sent = await sendTo("all", { title: `New form: ${r.title}`, body: r.due ? `Due ${fmtDay(r.due)}. Tap to fill it out.` : "Tap to fill it out.", url: "#forms" }, me.id);
    if (kind === "poll") sent = await sendTo("all", { title: `Find A Time: ${r.title}`, body: "Add your availability.", url: "#poll-" + id }, me.id);
    if (kind === "election") sent = await sendTo("all", { title: `Election: ${r.position}`, body: r.mode === "interest" ? "Sign up if you're interested." : "Video submissions are open.", url: "#elections" }, me.id);
    if (kind === "event") sent = await sendTo("all", { title: `New event: ${r.title}`, body: `${fmtDay(r.date)}${r.loc ? " · " + r.loc : ""}`, url: "#home" }, me.id);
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
