import { device } from "@shared/device";
import { loadValues, type SettingsValues } from "@shared/settings";
import { generateXpm2 } from "@busy-app/busy-lib";
import manifest from "./appmeta/manifest.json";
import { encodeQr, qrLayout, qrToXpm } from "./qr";
import { LANGS, tr, type Lang } from "./texts";
import { pixAscii, pixClean, pixGrid, pixWidth } from "./pixfont";

/**
 * Crowd: the room's phones become remotes for the BUSY Bar. The back shows a QR code; whoever scans it gets a page with
 * four answer buttons and a message box. Their taps travel through ntfy.sh (a free message relay, no account) to a
 * secret topic only this bar reads, and the bar runs the show:
 *
 * - POLL: the question and its answers on the back, live bars as votes come in, the winner when you close it.
 * - QUIZ: the same with a right answer and a timer; quick right answers score more; a leaderboard after each question.
 *   It plays by itself like a game show (3-2-1, the question, the answer, the scores, the next question), unless the
 *   setting is off or the organiser pauses it.
 * - WALL: messages from phones; you approve each one before it goes up on the back (or let them all through).
 *
 * The phone page sends one small message per action. It also listens (one long connection) to a "state" topic where the
 * bar says what is going on, so guests only see the buttons that matter now: the question and its answers, or the
 * message box. The bar polls ntfy (one request every few seconds, slower when nothing is expected).
 *
 * MESSAGE BUDGET: ntfy.sh's free tier takes 250 messages a day from one internet address, and every device on one
 * Wi-Fi shares an address. Reading is free; sending counts. So the bar sends only when what it shows changes, the
 * organiser's page counts the votes itself, and the remaining allowance shows on the organiser's screens.
 *
 * HOST: hold START in the lobby. The back shows a second QR code with a 6-digit PIN: the organiser's phone becomes a
 * remote with everything on it (live votes, the messages waiting, the scores) and every control. Its commands go to a
 * topic made from the room and the PIN, which guests never see.
 */

const APP = manifest.id;
const DEFAULT_SERVER = "https://ntfy.sh/";
const DEFAULT_PAGE = "https://foxanthrope.github.io/crowd/";
const STORE_KEY = "crowd_state";
const MAX_QUESTIONS = 8;
const MAX_OPTIONS = 4;
const MAX_WALL = 30; // approved messages kept
const MAX_QUEUE = 30; // messages waiting for the host
const MAX_PLAYERS = 60;
const COUNTDOWN_S = 3; // a quiz question shows 3-2-1 before the vote opens: everyone reads it, nobody gets a head start
const AUTO_ANSWER_S = 5; // auto quiz: the right answer stays up 5 s
const AUTO_BOARD_S = 6; // then the scores 6 s, then the next question
const BACKOFF_MS = 30000; // after ntfy says "too many requests"
const WALL_ROTATE_MS = 8000;
const POLL_MS: Record<string, number> = { lobby: 10000, ready: 10000, open: 5000, closed: 12000, board: 15000, wall: 8000, confirm: 15000, host: 5000 };
// ntfy.sh lets one address make 60 requests at once, then one every 5 seconds, polls included. While the organiser
// is busy (a tap in the last 20 s), the bar looks every 2.5 s so taps act fast; otherwise every 6 s at most, which
// refills what the busy moments used.
const HOST_BUSY_POLL_MS = 2500;
const HOST_IDLE_POLL_MS = 6000;
const HOST_BUSY_MS = 20000;
const HOST_ALIVE_MS = 25 * 60000; // the organiser's page says hello every 10 minutes; after 25 minutes of silence it is gone
const STATE_GAP_MS = 1500; // at most one state message to the phones every 1.5 s
const SNAP_GAP_MS = 2000; // a snapshot when what only the organiser sees changed (queue, wall, scores, QR): every 2 s at most
const COUNT_GAP_MS = 60000; // when only the phone count or the queue length grew: once a minute, the page sees those itself
const ACCOUNT_MS = 5 * 60000; // how often the bar asks ntfy.sh how many messages are left today

const WHITE = "#FFFFFFFF";
const DIM = "#9A9A9AFF";
const FAINT = "#5A5A5AFF";
const ORANGE = "#FF9F0AFF";
const GREEN = "#30D158FF";
const RED = "#FF3B30FF";
/** Answer colours and shapes, as the phone page shows them: A red triangle, B blue diamond, C yellow circle, D green square. */
const OPT_COLOR = ["#FF3B30FF", "#0A84FFFF", "#FFD60AFF", "#30D158FF"];
const LETTERS = "ABCD";

type Mode = "lobby" | "poll" | "quiz" | "wall" | "confirm" | "host";
type Phase = "ready" | "open" | "closed" | "board";
const MODES: Mode[] = ["poll", "quiz", "wall"];

interface Question {
  text: string;
  options: string[];
  right: number; // index of the right answer, -1 when none is marked
}
interface Player {
  n: string;
  s: number;
}
interface Note {
  n: string;
  t: string;
}
/** One message from a phone, as the page sends it. */
interface Incoming {
  u: string;
  n: string;
  k: string;
  a?: number;
  t?: string;
  x?: string; // organiser commands: which one
  v?: unknown; // and its value
  at?: string; // what the organiser saw ("<question>.<phase>"): a tap repeated while the bar was slow does nothing twice
}

const state = {
  lang: "en" as Lang,
  title: "",
  page: DEFAULT_PAGE,
  server: DEFAULT_SERVER, // the ntfy server: ntfy.sh, or your own for no daily limit
  approve: true,
  quizSeconds: 20,
  pollSeconds: 0, // 0: the poll stays open until closed by hand
  auto: true, // the quiz plays by itself
  paused: false, // the organiser paused it
  nextAt: 0, // seconds: when the auto quiz takes its next step (0: none)
  questions: [] as Question[], // the list of the mode in play: the poll's or the quiz's
  pollQs: [] as Question[], // the poll's own questions (no right answer)
  quizQs: [] as Question[], // the quiz's own questions
  room: "",
  pin: "", // 6 digits: the organiser's key
  hostAt: 0, // ms, when the organiser's page last spoke
  cmdAt: 0, // ms, the organiser's last command
  mode: "lobby" as Mode,
  pick: 0, // the mode highlighted in the lobby
  phase: "ready" as Phase,
  qi: 0, // the question shown
  openAt: 0, // seconds, when the vote opened
  closeAt: 0, // seconds, when it closed (votes sent before still count)
  votes: {} as Record<string, number>, // phone -> answer, for the open question
  players: {} as Record<string, Player>, // quiz scores
  seen: {} as Record<string, string>, // every phone that wrote, with its name
  queue: [] as Note[],
  queueAt: 0, // ntfy time of the newest message put in the queue: the organiser's page adds the ones after it
  queueRev: 0, // goes up each time a message leaves the queue
  wall: [] as Note[],
  wallAt: 0, // the approved message on the back
  wallShownAt: 0, // when it came up: the wall moves on only after WALL_ROTATE_MS
  showQr: false, // the wheel shows the QR over results
  hint: false, // alternates a few front lines
  newName: "", // the last player who joined, shown for a few seconds in the lobby
  newAt: 0,
  net: "ok" as "ok" | "offline" | "slow" | "quota",
  left: -1, // messages ntfy.sh still takes from this address today; -1 when unknown (or another server)
};

const t = (key: string) => tr(key, state.lang);

// --- Text helpers ------------------------------------------------------------------------------------------------------
/**
 * Text from people (names, messages, questions, answers) keeps its accents: the bar's fonts have none, so the app draws
 * it with its own pixel font. The phones' page cleans text exactly the same way (they compare names and messages).
 */
export function clean(s: string, max: number): string {
  return pixClean(String(s), 100000).slice(0, max).trim();
}
/** Without accents, for the bar's own small fonts ("Léa" -> "Lea"). */
export function ascii(s: string, max: number): string {
  const out = pixAscii(String(s));
  return out.length > max ? out.slice(0, max) : out;
}

/** About how many pixels a text takes in a font: the bar's fonts are proportional; this errs on the wide side. */
export function pxWidth(s: string, font: string): number {
  if (font === "tiny") return s.length * 4;
  const k = font === "small" ? 1 : font === "large" ? 1.55 : 1.4;
  let w = 0;
  for (const ch of s) {
    if (ch === "M" || ch === "W" || ch === "m" || ch === "w") w += 6.5;
    else if ("iljI.,:;!'|".includes(ch)) w += 2.5;
    else if (ch === " ") w += 3;
    else if (ch >= "A" && ch <= "Z") w += 5.5;
    else if (ch >= "0" && ch <= "9") w += 5;
    else w += 4.5;
  }
  return Math.ceil(w * k);
}

/** Splits text into lines that fit `maxPx` in `font`, on spaces where it can; the last line ends with ".." if cut. */
export function wrapPx(s: string, maxPx: number, font: string, lines: number): string[] {
  const words = s.split(" ");
  const out: string[] = [];
  let cur = "";
  const fits = (x: string) => pxWidth(x, font) <= maxPx;
  for (let w of words) {
    while (!fits(w)) {
      let cut = w.length - 1;
      while (cut > 1 && !fits(w.slice(0, cut))) cut--;
      if (cur) {
        out.push(cur);
        cur = "";
      }
      out.push(w.slice(0, cut));
      w = w.slice(cut);
    }
    if (!cur) cur = w;
    else if (fits(cur + " " + w)) cur += " " + w;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  if (out.length > lines) {
    out.length = lines;
    let last = out[lines - 1];
    while (last.length > 1 && !fits(last + "..")) last = last.slice(0, -1);
    out[lines - 1] = last + "..";
  }
  return out;
}

/** Splits text into lines of at most `max` characters, on spaces where it can. */
export function wrap(s: string, max: number, lines: number): string[] {
  const words = s.split(" ");
  const out: string[] = [];
  let cur = "";
  for (let w of words) {
    while (w.length > max) {
      if (cur) {
        out.push(cur);
        cur = "";
      }
      out.push(w.slice(0, max));
      w = w.slice(max);
    }
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= max) cur += " " + w;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  if (out.length > lines) {
    out.length = lines;
    const last = out[lines - 1];
    out[lines - 1] = (last.length >= max ? last.slice(0, max - 2) : last) + "..";
  }
  return out;
}

const wrapN = (i: number, n: number) => ((i % n) + n) % n;

// --- Questions ---------------------------------------------------------------------------------------------------------
/** "Question | answer | *right answer | answer": 2 to 4 answers; a star marks the quiz's right answer. */
export function parseQuestion(raw: unknown): Question | null {
  if (typeof raw !== "string") return null;
  const parts = raw.split("|").map((p) => p.trim());
  const text = clean(parts[0] || "", 120);
  const options: string[] = [];
  let right = -1;
  for (const p of parts.slice(1)) {
    if (!p) continue;
    if (options.length >= MAX_OPTIONS) break;
    let o = p;
    if (o.startsWith("*")) {
      if (right < 0) right = options.length;
      o = o.slice(1).trim();
    }
    const opt = clean(o, 40);
    if (opt) options.push(opt);
  }
  if (!text || options.length < 2) return null;
  return { text, options, right };
}

const QUICK: Question = { text: "", options: ["A", "B", "C", "D"], right: -1 };
const nowS = () => Math.floor(Date.now() / 1000);
/** A quiz question in its 3-2-1: open, but not yet taking votes. */
const counting = () => state.phase === "open" && nowS() < state.openAt;
/** When the open vote closes by itself (seconds), or 0. */
function voteEnd(): number {
  if (state.mode === "quiz") return state.openAt + state.quizSeconds;
  if (state.mode === "poll" && state.pollSeconds > 0) return state.openAt + state.pollSeconds;
  return 0;
}
const lastQuestion = () => state.qi >= state.questions.length - 1 || state.questions.length === 0;
const autoOn = () => state.mode === "quiz" && state.auto && !state.paused;
const question = (): Question => state.questions[state.qi] || QUICK;
const isQuick = () => state.questions.length === 0;

// --- Room and link -----------------------------------------------------------------------------------------------------
// Our own random numbers, seeded with the clock: the built-in generator starts the same way every time an app
// starts on the BUSY Bar, so two bars would otherwise make the same "secret" name.
let seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0 || 1;
function random(): number {
  seed ^= seed << 13;
  seed >>>= 0;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  seed >>>= 0;
  return seed / 4294967296;
}

function newRoom(): string {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  let s = "crowd";
  for (let i = 0; i < 12; i++) s += chars[Math.floor(random() * chars.length)];
  return s;
}
function newPin(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += String(Math.floor(random() * 10));
  return s;
}
/** Another ntfy server travels in the link after an "@" (host and path, https implied); ntfy.sh needs nothing. */
const serverTag = () => (state.server === DEFAULT_SERVER ? "" : "@" + state.server.replace(/^https:\/\//, "").replace(/\/$/, ""));
/** What the QR code holds: the phone page, with the room and the bar's language after the #. */
const joinLink = () => `${state.page}#${state.room}.${state.lang}${serverTag()}`;
/** The organiser's QR code: the same page, with the PIN too. */
const hostLink = () => `${state.page}#${state.room}.${state.lang}.${state.pin}${serverTag()}`;
/** Guests listen here to what the bar shows; the organiser talks and listens on a topic made from the room and PIN. */
const stateTopic = () => `${state.room}s`;
const hostTopic = () => `${state.room}h${state.pin}`;
/** Where the bar answers the organiser (snapshots): a topic of its own, so the bar never reads its own long messages back. */
const snapTopic = () => `${state.room}v${state.pin}`;
const hostAlive = () => state.hostAt > 0 && Date.now() - state.hostAt < HOST_ALIVE_MS;

// --- Votes and scores --------------------------------------------------------------------------------------------------
function tally(): number[] {
  const counts = question().options.map(() => 0);
  for (const u in state.votes) {
    const a = state.votes[u];
    if (a >= 0 && a < counts.length) counts[a]++;
  }
  return counts;
}

/** Points for a quiz answer: 0 when wrong, 500 to 1000 when right, more for a quick one. */
export function points(right: boolean, elapsed: number, limit: number): number {
  if (!right) return 0;
  const left = Math.max(0, Math.min(1, 1 - elapsed / limit));
  return 500 + Math.round(500 * left);
}

function ranking(): Array<{ u: string; n: string; s: number }> {
  const rows: Array<{ u: string; n: string; s: number }> = [];
  for (const u in state.players) rows.push({ u, n: state.players[u].n, s: state.players[u].s });
  rows.sort((a, b) => b.s - a.s || (a.n < b.n ? -1 : 1));
  return rows;
}

/** One phone message, at `time` (ntfy's, in seconds). */
export function receive(m: Incoming, time: number): void {
  if (!m || typeof m.u !== "string") return;
  // Phones are keyed "u" + their id: an id such as "__proto__" or "constructor" must not reach an object's built-ins.
  const id = m.u.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 16);
  if (!id) return;
  const u = "u" + id;
  const name = clean(typeof m.n === "string" ? m.n : "", 12) || state.seen[u] || `${t("anon")} ${id.slice(0, 3).toUpperCase()}`;
  if (state.seen[u] === undefined && Object.keys(state.seen).length >= 500) return;
  if (state.seen[u] === undefined || (m.k === "join" && state.seen[u] !== name)) {
    // a new player (or a new name): the bar says hello for a few seconds
    state.newName = name;
    state.newAt = Date.now();
  }
  state.seen[u] = name;
  if (time < bootAt) return; // sent before the app started: the phone counts, the rest is stale
  if (m.k === "vote" && (state.mode === "poll" || state.mode === "quiz")) {
    const a = typeof m.a === "number" && Number.isInteger(m.a) ? m.a : -1; // the page sends 0 to 3
    const q = question();
    const counts = state.phase === "open" || ((state.phase === "closed" || state.phase === "board") && time <= state.closeAt);
    if (!counts || !(a >= 0 && a < q.options.length) || state.votes[u] !== undefined || time < state.openAt - 1) return;
    state.votes[u] = a;
    if (state.mode === "quiz" && (state.players[u] || Object.keys(state.players).length < MAX_PLAYERS)) {
      const p = state.players[u] || { n: name, s: 0 };
      p.n = name;
      p.s += points(a === q.right, time - state.openAt, state.quizSeconds);
      state.players[u] = p;
    }
    if (onVote) onVote(); // everyone has answered (scores counted first)? then the vote closes
  } else if (m.k === "msg" && typeof m.t === "string") {
    const text = clean(m.t, 60);
    if (!text) return;
    const note = { n: name, t: text };
    if (state.approve) {
      if (state.queue.length < MAX_QUEUE) {
        state.queue.push(note);
        state.queueAt = Math.max(state.queueAt, time);
      }
    } else showNote(note);
  }
}

/** Takes the queue's message `i` off (shown or skipped). */
function unqueue(i: number): Note {
  state.queueRev++;
  return state.queue.splice(i, 1)[0];
}

function showNote(note: Note): void {
  state.wall.push(note);
  if (state.wall.length > MAX_WALL) state.wall.shift();
  state.wallAt = state.wall.length - 1;
  state.wallShownAt = Date.now();
}

// --- Storage: room, PIN and the wall survive a restart ------------------------------------------------------------------
function save(): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ room: state.room, pin: state.pin, pick: state.pick, wall: state.wall.slice(-10) }));
  } catch {
    // nothing to do: the next launch makes a new room
  }
}
function restore(): void {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw) as { room?: unknown; pin?: unknown; pick?: unknown; wall?: unknown };
    if (typeof s.room === "string" && /^crowd[a-z0-9]{8,20}$/.test(s.room)) state.room = s.room;
    if (typeof s.pin === "string" && /^\d{6}$/.test(s.pin)) state.pin = s.pin;
    if (typeof s.pick === "number") state.pick = wrapN(Math.floor(s.pick), MODES.length);
    if (Array.isArray(s.wall)) {
      state.wall = [];
      for (const w of s.wall as Note[]) if (w && typeof w.t === "string" && typeof w.n === "string") state.wall.push({ n: clean(w.n, 12), t: clean(w.t, 60) });
    }
    state.wallAt = Math.max(0, state.wall.length - 1);
  } catch {
    // a damaged save: start clean
  }
}

// --- Pictures ----------------------------------------------------------------------------------------------------------
const SHAPES = [
  ["...#...", "...#...", "..###..", "..###..", ".#####.", ".#####.", "#######"],
  ["...#...", "..###..", ".#####.", "#######", ".#####.", "..###..", "...#..."],
  ["..###..", ".#####.", "#######", "#######", "#######", ".#####.", "..###.."],
  ["#######", "#######", "#######", "#######", "#######", "#######", "#######"],
];
const MODE_ICON: Record<string, [string[], string]> = {
  poll: [["............", "........##..", "........##..", "....##..##..", "....##..##..", "##..##..##..", "##..##..##..", "##..##..##..", "##..##..##..", "##..##..##..", "############", "............"], ORANGE],
  quiz: [["...######...", "..########..", ".###....###.", ".##......##.", ".......###..", "......###...", ".....###....", ".....##.....", ".....##.....", "............", ".....##.....", ".....##....."], "#BF5AF2FF"],
  wall: [["############", "#..........#", "#.########.#", "#..........#", "#.######...#", "#..........#", "############", "....##......", "...##.......", "..##........", "............", "............"], "#0A84FFFF"],
  room: [["###.###.###.", "###.###.###.", "###.###.###.", "............", "###.###.###.", "###.###.###.", "###.###.###.", "............", "###.###.###.", "###.###.###.", "###.###.###.", "............"], WHITE],
};
const xpmCache: Record<string, string> = {};
/** Pictures are kept to draw them again quickly; a cap keeps the memory small. */
function trimCache(): void {
  const keys = Object.keys(xpmCache);
  if (keys.length >= 60) for (const k of keys) delete xpmCache[k];
}
function icon(grid: string[], color: string): string {
  const key = color + grid.join("");
  if (!xpmCache[key]) trimCache();
  if (!xpmCache[key]) xpmCache[key] = generateXpm2({ palette: { "#": color.slice(0, 7), ".": "none" }, grid });
  return xpmCache[key];
}
let qrCache = { link: "", xpm: "", px: 0 };
function qrArt(box: number, link = joinLink()): { xpm: string; px: number } {
  if (qrCache.link !== link || qrCache.px > box) {
    const qr = encodeQr(link);
    if (!qr) return { xpm: "", px: 0 };
    const { scale, quiet, px } = qrLayout(qr.size, box);
    qrCache = { link, xpm: qrToXpm(qr, scale, quiet), px };
  }
  return qrCache;
}

// --- Drawing -----------------------------------------------------------------------------------------------------------
type El = Record<string, unknown> & { id: string };
const W = 53; // front text width after the icon
const BX = 84; // back: the column right of the QR code
const BW = 63;
const BC = BX + Math.floor(BW / 2);
const CX = 74; // back centre (the status bar takes the right 12 px)

/** A text element; `room` is the width it may take: only a longer text gets a width, which makes it scroll. */
function text(id: string, s: string, font: string, color: string, x: number, y: number, align = "top_left", room = 0, display = "front"): El {
  const e: El = { id, type: "text", text: s || " ", font, color, x, y, align, display };
  if (room > 0 && pxWidth(e.text as string, font) > room) {
    e.width = room;
    if (align === "top_mid") e.x = x - Math.floor(room / 2); // a scrolling text starts at its left edge
    e.align = "top_left";
  }
  return e;
}
// People's text in the pixel font. A line too long for its room slides: a pause on its start, 2 pixels every 100 ms,
// a pause on its end, again.
const SLIDE_WAIT = 1000, SLIDE_STEP = 100, SLIDE_END = 1500;
let sliding = false; // a line slides on the screen being drawn: redraw often
const slideFrom = Date.now();
const lineGrids: Record<string, string[]> = {};
const textPics: Record<string, string> = {};
function lineGrid(s: string, cropTop: boolean): string[] {
  const key = (cropTop ? "c" : "f") + s;
  if (!lineGrids[key]) {
    if (Object.keys(lineGrids).length >= 16) for (const k in lineGrids) delete lineGrids[k];
    let g = pixGrid(s, 1);
    // the top row is only for accents on capitals (É): the front, short of room, drops it when it is empty
    if (cropTop && g.length && !g[0].includes("#")) g = g.slice(1);
    lineGrids[key] = g;
  }
  return lineGrids[key];
}
/**
 * A line of people's text: like text(), in the app's pixel font (with accents). `y` is where the bar's small font would
 * start; the line is 11 pixels high (capitals from its third row). Null for an empty line.
 */
function ptext(id: string, s: string, color: string, x: number, y: number, align: "top_left" | "top_mid", room: number, display = "front", cropTop = false): El | null {
  const full = lineGrid(s, cropTop);
  if (!full.length) return null;
  const w = full[0].length;
  let grid = full;
  if (w > room) {
    const over = w - room;
    const period = SLIDE_WAIT + Math.ceil(over / 2) * SLIDE_STEP + SLIDE_END;
    const t = (Date.now() - slideFrom) % period;
    const off = t < SLIDE_WAIT ? 0 : Math.min(over, Math.floor((t - SLIDE_WAIT) / SLIDE_STEP) * 2);
    grid = full.map((r) => r.slice(off, off + room));
    sliding = true;
  }
  const shown = grid[0].length;
  const left = align === "top_mid" ? x - Math.floor(shown / 2) : x;
  const key = `${color}:${cropTop ? 1 : 0}:${s}`;
  let data = w <= room ? textPics[key] : "";
  if (!data) {
    data = generateXpm2({ palette: { "#": color.slice(0, 7), ".": "none" }, grid });
    if (w <= room) {
      // a line's picture weighs about 2 KiB: only the screen's own lines are kept (a sliding line changes every frame)
      if (Object.keys(textPics).length >= 16) for (const k in textPics) delete textPics[k];
      textPics[key] = data;
    }
  }
  return img(id, data, Math.max(0, left), Math.max(0, cropTop ? y : y - 1), display);
}
const pushP = (els: El[], e: El | null) => { if (e) els.push(e); };
/** People's text on lines of `maxPx` in the pixel font, on spaces where it can; the last line ends with ".." if cut. */
export function pwrap(s: string, maxPx: number, lines: number): string[] {
  const out: string[] = [];
  let cur = "";
  const fits = (x: string) => pixWidth(x) <= maxPx;
  for (let w of s.split(" ")) {
    while (w && !fits(w)) {
      const chars = Array.from(w);
      let cut = chars.length - 1;
      while (cut > 1 && !fits(chars.slice(0, cut).join(""))) cut--;
      if (cur) {
        out.push(cur);
        cur = "";
      }
      out.push(chars.slice(0, cut).join(""));
      w = chars.slice(cut).join("");
    }
    if (!w) continue;
    if (!cur) cur = w;
    else if (fits(cur + " " + w)) cur += " " + w;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  if (out.length > lines) {
    out.length = lines;
    let last = Array.from(out[lines - 1]);
    while (last.length > 1 && !fits(last.join("") + "..")) last = last.slice(0, -1);
    out[lines - 1] = last.join("") + "..";
  }
  return out;
}
const rect = (id: string, x: number, y: number, w: number, h: number, color: string, display = "front"): El => ({
  id, type: "rectangle", x, y, width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)), fill: "solid", fill_colors: [color], border_width: 0, display,
});
const img = (id: string, data: string, x: number, y: number, display = "front"): El => ({ id, type: "xpmbitmap", data, x, y, align: "top_left", display });

function frontEls(): El[] {
  const els: El[] = [];
  const iconEl = (grid: string[], color: string) => els.push(img("f_icon", icon(grid, color), 2, 2));
  if (state.mode === "lobby") {
    const m = MODES[state.pick];
    iconEl(MODE_ICON[m][0], MODE_ICON[m][1]);
    els.push(text("f_title", t("m_" + m), "small", WHITE, 17, 0, "top_left", W));
    if (fresh()) els.push(text("f_sub", `+ ${ascii(state.newName, 40)}`, "tiny", GREEN, 17, 10, "top_left", W));
    else els.push(text("f_sub", state.hint ? t("go") : `${count()} ${t(count() === 1 ? "phone" : "phones")}`, "tiny", DIM, 17, 10, "top_left", W));
  } else if (state.mode === "host") {
    iconEl(MODE_ICON.room[0], hostAlive() ? GREEN : ORANGE);
    els.push(text("f_title", `PIN ${state.pin}`, "small", WHITE, 17, 0, "top_left", W));
    els.push(text("f_sub", hostAlive() ? t("host_on") : state.hint ? "BACK" : t("host_scan"), "tiny", hostAlive() ? GREEN : DIM, 17, 10, "top_left", W));
  } else if (state.mode === "confirm") {
    iconEl(MODE_ICON.room[0], RED);
    els.push(text("f_title", t("new_room"), "small", WHITE, 17, 0, "top_left", W));
    els.push(text("f_sub", "OK / BACK", "tiny", DIM, 17, 10, "top_left", W));
  } else if (state.mode === "poll" || state.mode === "quiz") {
    const counts = tally();
    const total = counts.reduce((a, b) => a + b, 0);
    if (counting()) {
      iconEl(MODE_ICON.quiz[0], MODE_ICON.quiz[1]);
      els.push({ id: "f_title", type: "countdown", timestamp: String(state.openAt), direction: "time_left", show_hours: "when_non_zero", color: ORANGE, x: 17, y: 0, align: "top_left", display: "front" });
      els.push(text("f_sub", t("get_ready"), "tiny", WHITE, 17, 10, "top_left", W));
    } else if (state.phase === "ready") {
      iconEl(MODE_ICON[state.mode][0], MODE_ICON[state.mode][1]);
      els.push(text("f_title", isQuick() ? t("quick") : `Q${state.qi + 1}/${state.questions.length}`, "small", WHITE, 17, 0, "top_left", W));
      els.push(text("f_sub", isQuick() ? t("go") : ascii(question().text, 200), "tiny", DIM, 17, 10, "top_left", W));
    } else if (state.phase === "board") {
      const top = ranking()[0];
      iconEl(MODE_ICON.quiz[0], MODE_ICON.quiz[1]);
      if (top) pushP(els, ptext("f_name", top.n, WHITE, 17, 0, "top_left", W, "front", true));
      else els.push(text("f_title", t("board"), "small", WHITE, 17, 0, "top_left", W));
      els.push(text("f_sub", top ? `${top.s}` : t("nobody"), "tiny", ORANGE, 17, 10, "top_left", W));
    } else {
      // live bars, one per answer, in the answer's colour; the total (or the quiz timer) on the left
      const n = counts.length;
      const max = Math.max(1, ...counts);
      const barW = Math.floor((72 - 24 - (n - 1) * 2) / n);
      for (let i = 0; i < n; i++) {
        const h = counts[i] === 0 ? 1 : Math.max(2, Math.round((counts[i] / max) * 14));
        const x = 24 + i * (barW + 2);
        const winner = state.phase === "closed" && (state.mode === "quiz" ? i === question().right : counts[i] === max && total > 0);
        const dim = state.phase === "closed" && !winner;
        els.push(rect(`f_bar${i}`, x, 16 - h, barW, h, dim ? FAINT : OPT_COLOR[i]));
      }
      if (state.phase === "open" && voteEnd() > 0) {
        els.push({ id: "f_count", type: "countdown", timestamp: String(voteEnd()), direction: "time_left", show_hours: "when_non_zero", color: ORANGE, x: 11, y: 4, align: "top_mid", display: "front" });
      } else els.push(text("f_count", String(total), "small", state.phase === "open" ? WHITE : ORANGE, 11, 4, "top_mid"));
    }
  } else if (state.mode === "wall") {
    iconEl(MODE_ICON.wall[0], MODE_ICON.wall[1]);
    if (state.approve && state.queue.length > 0) {
      const q = state.queue[0];
      els.push(text("f_title", `${state.queue.length} ${t("waiting")}`, "small", ORANGE, 17, 0, "top_left", W));
      els.push(text("f_sub", state.hint ? `${t("approve")}  ${t("reject")}` : ascii(`${q.n}: ${q.t}`, 200), "tiny", WHITE, 17, 10, "top_left", W));
    } else {
      els.push(text("f_title", t("m_wall"), "small", WHITE, 17, 0, "top_left", W));
      els.push(text("f_sub", state.approve ? t("no_new") : `${state.wall.length} ${t("messages")}`, "tiny", DIM, 17, 10, "top_left", W));
    }
  }
  return els;
}

const count = () => Object.keys(state.seen).length;
/** A player joined in the last 5 seconds. */
const fresh = () => !!state.newName && Date.now() - state.newAt < 5000;
/** Everyone who joined, newest first (the organiser's and the guests' pages show the names). */
function names(max: number): string[] {
  const all = Object.keys(state.seen).map((u) => state.seen[u]);
  return all.slice(-max).reverse();
}

/** The QR code on the left of the back, with the room's join line beside it. */
function qrPanel(els: El[], link = joinLink()): void {
  const art = qrArt(80, link);
  if (art.xpm) els.push(img("b_qr", art.xpm, Math.floor((80 - art.px) / 2), Math.floor((80 - art.px) / 2), "back"));
}

function backEls(): El[] {
  const els: El[] = [];
  const B = "back";
  const netLine = state.net === "ok" ? "" : t(state.net);
  if (state.mode === "host") {
    qrPanel(els, hostLink());
    els.push(text("b_t", t("host"), "bold", WHITE, BC, 4, "top_mid", BW, B));
    wrapPx(t("host_hint"), BW, "tiny", 3).forEach((l, i) => els.push(text(`b_l${i}`, l, "tiny", DIM, BC, 18 + i * 8, "top_mid", BW, B)));
    els.push(text("b_pin", state.pin, "bold", ORANGE, BC, 46, "top_mid", BW, B));
    els.push(text("b_l4", netLine || (hostAlive() ? t("host_on") : "PIN"), "tiny", netLine ? RED : hostAlive() ? GREEN : FAINT, BC, 60, "top_mid", BW, B));
    // what ntfy.sh still takes today from this address (bar, phones on the same Wi-Fi and organiser together)
    els.push(text("b_l5", state.left >= 0 ? `${state.left} ${t("left")}` : "BACK", "tiny", state.left >= 0 && state.left < 50 ? ORANGE : FAINT, BC, 70, "top_mid", BW, B));
    return els;
  }
  if (state.mode === "lobby" || state.mode === "confirm") {
    qrPanel(els);
    if (state.mode === "confirm") {
      els.push(text("b_t", t("new_room"), "bold", WHITE, BC, 6, "top_mid", BW, B));
      wrapPx(t("new_room_hint"), BW, "tiny", 6).forEach((l, i) => els.push(text(`b_l${i}`, l, "tiny", DIM, BC, 20 + i * 8, "top_mid", BW, B)));
      return els;
    }
    const title = state.title || "CROWD";
    // a title with accents in the pixel font, else the bar's bold one
    if (/^[\x20-\x7e]*$/.test(title)) els.push(text("b_t", title, "bold", WHITE, BC, 4, "top_mid", BW, B));
    else pushP(els, ptext("b_tp", title, WHITE, BC, 5, "top_mid", BW, B));
    els.push(text("b_l0", t("scan"), "tiny", DIM, BC, 18, "top_mid", BW, B));
    els.push(text("b_big", String(count()), "large", WHITE, BC, 29, "top_mid", BW, B));
    els.push(text("b_l1", t(count() === 1 ? "phone" : "phones"), "tiny", DIM, BC, 44, "top_mid", BW, B));
    const l2 = netLine || (fresh() ? `+ ${state.newName}` : hostAlive() ? t("host_on") : `${t("room")} ${state.room.slice(-4).toUpperCase()}`);
    els.push(text("b_l2", l2, "tiny", netLine ? RED : fresh() || hostAlive() ? GREEN : FAINT, BC, 54, "top_mid", BW, B));
    els.push(text("b_l3", t("m_" + MODES[state.pick]), "small", ORANGE, BC, 66, "top_mid", BW, B));
    return els;
  }
  if (state.mode === "poll" || state.mode === "quiz") {
    const q = question();
    if (state.showQr && state.phase !== "board") {
      qrPanel(els);
      els.push(text("b_t", t("scan"), "small", WHITE, BC, 20, "top_mid", BW, B));
      els.push(text("b_big", String(count()), "large", WHITE, BC, 34, "top_mid", BW, B));
      els.push(text("b_l1", t(count() === 1 ? "phone" : "phones"), "tiny", DIM, BC, 50, "top_mid", BW, B));
      return els;
    }
    if (state.phase === "board") {
      const rows = ranking();
      const last = state.qi >= state.questions.length - 1 || isQuick();
      els.push(text("b_t", t(last ? "final" : "board"), "bold", WHITE, CX, 2, "top_mid", 144, B));
      if (rows.length === 0) els.push(text("b_l0", t("nobody"), "small", DIM, CX, 30, "top_mid", 144, B));
      rows.slice(0, 5).forEach((r, i) => {
        const y = 16 + i * 10;
        pushP(els, ptext(`b_r${i}`, `${i + 1}. ${r.n}`, i === 0 ? WHITE : DIM, 8, y, "top_left", 112, B));
        els.push(text(`b_s${i}`, String(r.s), "small", i === 0 ? WHITE : DIM, 140, y, "top_right", 0, B));
      });
      els.push(text("b_f", t(last ? "final_foot" : state.nextAt > 0 ? "auto_foot" : "board_foot"), "tiny", FAINT, CX, 72, "top_mid", 144, B));
      return els;
    }
    // the question on two lines, then one row per answer: shape, letter, answer, bar and count
    const head = isQuick() ? t("quick_hint") : q.text;
    const lines = pwrap(head, 144, 2);
    lines.forEach((l, i) => pushP(els, ptext(`b_q${i}`, l, WHITE, CX, 1 + i * 10, "top_mid", 144, B)));
    const counts = tally();
    const total = counts.reduce((a, b) => a + b, 0);
    const max = Math.max(1, ...counts);
    const plain = state.phase === "ready" || counting(); // the answers without bars
    const top = 21;
    const rowH = q.options.length <= 2 ? 16 : q.options.length === 3 ? 13 : 11;
    for (let i = 0; i < q.options.length; i++) {
      const y = top + i * rowH;
      const right = state.mode === "quiz" && state.phase === "closed" && i === q.right;
      const best = state.phase === "closed" && (state.mode === "quiz" ? right : counts[i] === max && total > 0);
      const color = state.phase === "closed" && !best ? FAINT : WHITE;
      els.push(img(`b_sh${i}`, icon(SHAPES[i], color === FAINT ? FAINT : WHITE), 2, y + 1, B));
      pushP(els, ptext(`b_o${i}`, isQuick() ? LETTERS[i] : `${LETTERS[i]} ${q.options[i]}`, color, 12, y, "top_left", plain ? 130 : 64, B));
      if (!plain) {
        const w = counts[i] === 0 ? 1 : Math.max(2, Math.round((counts[i] / max) * 46));
        els.push(rect(`b_b${i}`, 78, y + 2, w, 6, color === FAINT ? FAINT : best ? WHITE : DIM, B));
        const label = state.phase === "closed" && total > 0 ? `${Math.round((counts[i] * 100) / total)}%` : String(counts[i]);
        els.push(text(`b_c${i}`, label, "tiny", color, 145, y + 1, "top_right", 0, B));
      }
    }
    let foot = "";
    if (state.phase === "ready") foot = isQuick() ? t("go") : t("ready_foot");
    else if (counting()) foot = t("get_ready");
    else if (state.phase === "open") foot = `${total} ${t(total === 1 ? "vote1" : "votes")} - ${t("ok_close")}`;
    else foot = state.nextAt > 0 ? t("auto_foot") : t("closed_foot");
    els.push(text("b_f", netLine || foot, "tiny", netLine ? RED : FAINT, CX, 73, "top_mid", 144, B));
    return els;
  }
  if (state.mode === "wall") {
    qrPanel(els);
    const note = state.wall[state.wallAt];
    if (!note) {
      wrapPx(t("wall_empty"), BW, "small", 6).forEach((l, i) => els.push(text(`b_l${i}`, l, "small", DIM, BC, 8 + i * 10, "top_mid", BW, B)));
    } else {
      pushP(els, ptext("b_wn", note.n, ORANGE, BC, 2, "top_mid", BW, B));
      pwrap(note.t, BW, 6).forEach((l, i) => pushP(els, ptext(`b_wl${i}`, l, WHITE, BC, 13 + i * 10, "top_mid", BW, B)));
      if (state.wall.length > 1) els.push(text("b_f", `${state.wallAt + 1}/${state.wall.length}`, "tiny", FAINT, BC, 74, "top_mid", BW, B));
    }
    if (netLine) els.push(text("b_net", netLine, "tiny", RED, BC, 74, "top_mid", BW, B));
    return els;
  }
  return els;
}

// --- Rendering: only what changed, one request at a time ---------------------------------------------------------------
const shown: Record<string, string> = {};
let drawing = false;
let again = false;
let animTimer: ReturnType<typeof setInterval> | undefined;
/** A sliding line is drawn every 100 ms, and only while one slides. */
function animate(on: boolean): void {
  if (on && animTimer === undefined && !stopped) animTimer = setInterval(() => redraw(), SLIDE_STEP);
  if ((!on || stopped) && animTimer !== undefined) {
    clearInterval(animTimer);
    animTimer = undefined;
  }
}
let stopped = false;

function report(e: unknown): void {
  console.error(String((e as { message?: string })?.message ?? e));
}

async function flush(): Promise<void> {
  if (drawing) {
    again = true;
    return;
  }
  drawing = true;
  try {
    do {
      again = false;
      sliding = false;
      const els = [...frontEls(), ...backEls()];
      animate(sliding);
      const ids: Record<string, true> = {};
      const changed: El[] = [];
      for (const e of els) {
        ids[e.id] = true;
        const key = JSON.stringify(e);
        if (shown[e.id] !== key) changed.push(e);
      }
      const gone = Object.keys(shown).filter((id) => !ids[id]);
      // an element whose type changes must be cleared first: the bar keeps an id's first type
      for (const e of changed) if (shown[e.id] && JSON.parse(shown[e.id]).type !== e.type) gone.push(e.id);
      if (gone.length) {
        await device.DisplayClear({ application_name: APP, element_ids: gone } as never);
        for (const id of gone) delete shown[id];
      }
      if (stopped) return;
      if (changed.length) {
        await device.DisplayDraw({ application_name: APP, priority: 50, elements: changed as never });
        for (const e of changed) shown[e.id] = JSON.stringify(e);
      }
    } while (again && !stopped);
  } catch (e) {
    report(e);
    for (const k in shown) delete shown[k]; // redraw everything next time
  } finally {
    drawing = false;
  }
}
const redraw = () => {
  if (stopped) return;
  void flush();
  schedulePublish();
};

// --- ntfy --------------------------------------------------------------------------------------------------------------
let since = "";
let bootAt = 0; // seconds, when the app started
const LOOK_BACK_S = 300; // at start, phones that joined in the last 5 minutes are counted again
let polling = false;
let pollTimer: ReturnType<typeof setTimeout> | undefined;
let backoffUntil = 0;
let pubBlockedUntil = 0; // the day's sending allowance is used up: no sending for a while, but reading goes on
// The bar keeps its own count of ntfy.sh's allowance (60 requests, plus one every 5 s), with a margin for the phones
// that may share its address, and slows down before running out instead of after.
const TOKENS_MAX = 40;
const TOKEN_MS = 5000;
let tokens = TOKENS_MAX;
let tokensAt = 0;
function refill(): void {
  const now = Date.now();
  if (tokensAt === 0) tokensAt = now;
  const n = Math.floor((now - tokensAt) / TOKEN_MS);
  if (n > 0) {
    tokens = Math.min(TOKENS_MAX, tokens + n);
    tokensAt += n * TOKEN_MS;
  }
  if (tokens >= TOKENS_MAX) tokensAt = now;
}
function spend(): void {
  refill();
  tokens--;
}
let lastOk = 0; // when ntfy.sh last answered
const STALE_MS = 120000; // after 2 minutes without an answer, skip what piled up: only the last minute still matters

/** Reads ntfy's answer: one JSON object per line; messages carry the phone's JSON in "message". */
export function parseNtfy(body: string): Array<{ id: string; time: number; topic: string; m: Incoming }> {
  const out: Array<{ id: string; time: number; topic: string; m: Incoming }> = [];
  for (const line of body.split("\n")) {
    const l = line.trim();
    if (!l) continue;
    try {
      const ev = JSON.parse(l) as { id?: string; time?: number; event?: string; message?: string; topic?: string };
      if (ev.event !== "message" || typeof ev.id !== "string") continue;
      let m: Incoming | null = null;
      try {
        m = JSON.parse(String(ev.message)) as Incoming;
      } catch {
        m = null;
      }
      out.push({ id: ev.id, time: typeof ev.time === "number" ? ev.time : Math.floor(Date.now() / 1000), topic: typeof ev.topic === "string" ? ev.topic : "", m: m as Incoming });
    } catch {
      // a broken line: skip it
    }
  }
  return out;
}

function pollDelay(): number {
  let d = modeDelay();
  if (hostAlive()) d = Math.min(d, Date.now() - state.cmdAt < HOST_BUSY_MS ? HOST_BUSY_POLL_MS : HOST_IDLE_POLL_MS);
  // allowance running low: no faster than it refills, a little slower when nearly gone
  if (state.net === "offline") return Math.max(d, 10000); // no Wi-Fi: look now and then, the backlog waits on ntfy.sh
  refill();
  if (tokens < 5) return Math.max(d, 3 * TOKEN_MS);
  if (tokens < 15) return Math.max(d, TOKEN_MS + 2000);
  return d;
}
function modeDelay(): number {
  if (state.mode === "poll" || state.mode === "quiz") return POLL_MS[state.phase] || 10000;
  return POLL_MS[state.mode] || 10000;
}

function schedulePoll(ms: number): void {
  if (stopped) return;
  refill();
  if (tokens < 15) ms = Math.max(ms, pollDelay()); // a quick look on a phase change, unless the allowance runs low
  if (pollTimer !== undefined) clearTimeout(pollTimer);
  pollTimer = setTimeout(poll, ms);
}

function poll(): void {
  pollTimer = undefined;
  if (stopped || polling) return;
  const now = Date.now();
  if (now < backoffUntil) return schedulePoll(backoffUntil - now);
  polling = true;
  // Back after a long cut (no Wi-Fi, ntfy.sh down): the room may hold hundreds of old messages, too many for the
  // bar's memory. Votes from minutes ago are stale anyway: read only the last minute.
  if (lastOk > 0 && now - lastOk > STALE_MS) since = String(Math.floor(now / 1000) - 60);
  // one request reads both the guests' room and the organiser's topic
  spend();
  fetch(`${state.server}${state.room},${hostTopic()}/json?poll=1&since=${since}`)
    .then((res) => {
      if (res.status === 429) {
        backoffUntil = Date.now() + BACKOFF_MS;
        state.net = "slow";
        tokens = 0; // ntfy.sh's count says empty: believe it
        return "";
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} from ntfy.sh`);
      // an answer, even an empty one (nothing new): the connection is fine (reading still works when the day's
      // sending allowance is used up, so "quota" stays until a message gets through or the count says otherwise)
      lastOk = Date.now();
      if (state.net !== "quota") state.net = "ok";
      return res.text();
    })
    .then((body) => {
      if (body === "") return;
      for (const ev of parseNtfy(body)) {
        since = ev.id;
        if (!ev.m) continue;
        if (ev.topic === hostTopic()) {
          // the organiser's commands
          if (ev.m.k === "cmd" && ev.time >= bootAt && onCommand) onCommand(ev.m);
        } else receive(ev.m, ev.time);
      }
    })
    .catch((e) => {
      state.net = "offline";
      tokens = Math.min(TOKENS_MAX, tokens + 1); // it never reached ntfy.sh
      report(e);
    })
    .then(() => {
      polling = false;
      if (Date.now() - accountAt > ACCOUNT_MS) checkAccount();
      redraw();
      schedulePoll(pollDelay());
    });
}

// --- What the bar tells the phones -------------------------------------------------------------------------------------
let onCommand: ((m: Incoming) => void) | null = null;
let onVote: (() => void) | null = null;
let pubTimer: ReturnType<typeof setTimeout> | undefined;
let lastState = "";
let lastStateAt = 0;
let lastSnap = "";
let lastSnapAt = 0;
let lastShape = ""; // the snapshot's important part
let lastNums = ""; // its phone count and queue length

/** What guests need to show the right buttons: the mode, the question and its answers, the results. The organiser's
 * page reads it too, for the mode, the question and the phase. */
function guestState(): Record<string, unknown> {
  const m = state.mode === "confirm" || state.mode === "host" ? "lobby" : state.mode;
  // bt: when the bar started; a phone that joined before says hello again, so the count starts right after a restart
  const out: Record<string, unknown> = { k: "state", v: 1, m, room: state.room.slice(-4).toUpperCase(), bt: bootAt };
  if (m === "poll" || m === "quiz") {
    const q = question();
    out.p = state.phase;
    out.qk = `${state.qi}.${state.openAt}`; // one key per vote: a phone answers each only once
    out.q = isQuick() ? "" : q.text;
    out.o = q.options;
    if (state.phase === "open" && voteEnd() > 0) out.end = voteEnd();
    if (m === "quiz" && state.phase === "open") out.go = state.openAt; // the 3-2-1 ends here: phones unlock then
    if (state.nextAt > 0) out.nx = state.nextAt; // the auto quiz's next step, for a countdown on the phones
    if (state.phase === "closed" || state.phase === "board") {
      const c = tally();
      const tot = c.reduce((a, b) => a + b, 0);
      out.res = c.map((x) => (tot ? Math.round((x * 100) / tot) : 0));
      if (m === "quiz") out.right = q.right;
    }
    if (m === "quiz" && state.phase === "board") {
      // the leaderboard on every phone: the top 30 by name (each phone finds its own line), and whether it is the last
      out.sc = ranking().slice(0, 30).map((r) => [r.n.slice(0, 12), r.s]);
      out.fin = lastQuestion() ? 1 : 0;
    }
  } else if (m === "wall") out.ap = state.approve;
  return out;
}

/** What only the organiser's page needs, beside the guests' state (mode, question, phase) and the guests' own messages
 * (votes, wall messages, joins), which the page reads itself. Kept small: ntfy takes 4 KB per message. */
function hostSnap(): Record<string, unknown> {
  const voting = state.mode === "poll" || state.mode === "quiz";
  const settled = voting && (state.phase === "closed" || state.phase === "board");
  return {
    k: "snap",
    v: 2,
    m: state.mode === "confirm" || state.mode === "host" ? "lobby" : state.mode,
    p: state.phase,
    qi: state.qi,
    oa: state.openAt,
    ca: state.closeAt,
    qs: state.questions.map((q) => q.text.slice(0, 40)),
    rs: state.questions.map((q) => q.right),
    o: question().options,
    end: state.phase === "open" ? voteEnd() : 0,
    au: state.auto, // the quiz plays by itself (setting)
    pa: state.paused, // paused by the organiser
    nx: state.nextAt,
    c: settled ? tally() : [], // final counts; while the vote is open the page counts the votes itself
    ph: count(),
    pl: names(40).map((n) => n.slice(0, 12)), // who joined, newest first
    bt: bootAt,
    b: settled ? ranking().slice(0, 5).map((r) => [r.n, r.s]) : [],
    q: state.queue.slice(0, 6).map((n) => [n.n, n.t]),
    nq: state.queue.length,
    qt: state.queueAt,
    w: state.wall.slice(-3).map((n) => [n.n, n.t]),
    ap: state.approve,
    qr: state.showQr,
    net: state.net,
    left: state.left,
  };
}

let settledShape = "";
/** The part of the snapshot worth a message of its own. Not the mode, question or phase (the guests' state carries
 * them), nor what the page counts itself (votes, phones, new wall messages): the questions, the QR switch, the
 * approval setting, a message leaving the queue, and the final counts and scores once a vote closes. */
function snapShape(snap: Record<string, unknown>): string {
  if ((snap.c as number[]).length) settledShape = JSON.stringify([snap.qi, snap.oa, snap.c, snap.b]);
  return JSON.stringify([snap.qs, snap.rs, snap.ap, snap.qr, state.queueRev, settledShape, snap.net === "quota", snap.au, snap.pa]);
}

/** Sends one message; "failed" runs when it did not get through, so the caller can send it again later. */
function publish(topic: string, body: string, failed: () => void): void {
  if (Date.now() < backoffUntil || Date.now() < pubBlockedUntil) return failed();
  spend();
  fetch(`${state.server}${topic}/publish?message=${encodeURIComponent(body)}`)
    .then((res) =>
      res.text().then((answer) => {
        if (res.status === 429) {
          // two different refusals: too fast (wait a little), or the day's 250 messages are used up (wait for tomorrow)
          const quota = /quota|daily/i.test(answer);
          if (quota) {
            pubBlockedUntil = Date.now() + 5 * 60000; // try again in 5 minutes; the bar keeps reading meanwhile
            state.net = "quota";
            state.left = 0;
          } else {
            backoffUntil = Date.now() + BACKOFF_MS;
            state.net = "slow";
            tokens = 0;
          }
          redraw();
        }
        if (!res.ok) {
          console.log(`Crowd: ntfy.sh refused an update (HTTP ${res.status}${state.net === "quota" ? ", daily limit reached" : ""}), trying again`);
          failed();
        } else {
          if (state.net === "quota") state.net = "ok";
          if (state.left > 0) state.left--;
        }
      }),
    )
    .catch((e) => {
      tokens = Math.min(TOKENS_MAX, tokens + 1);
      failed();
      report(e);
    });
}
let accountAt = 0;
/** Asks ntfy.sh how many messages this address may still send today (reading it costs no message). */
function checkAccount(): void {
  if (stopped || state.server !== DEFAULT_SERVER || Date.now() < backoffUntil) return;
  accountAt = Date.now();
  spend();
  fetch(`${state.server}v1/account`)
    .then((res) => (res.ok ? res.text() : ""))
    .then((body) => {
      if (!body) return;
      const a = JSON.parse(body) as { stats?: { messages_remaining?: unknown } };
      const n = a.stats?.messages_remaining;
      if (typeof n !== "number") return;
      state.left = Math.max(0, Math.floor(n));
      if (state.left === 0) state.net = "quota";
      else {
        pubBlockedUntil = 0; // a new day: send again
        if (state.net === "quota") state.net = "ok";
      }
      redraw();
    })
    .catch(report);
}

let retryTimer: ReturnType<typeof setTimeout> | undefined;
/** An update that did not get through is sent again a few seconds later. */
function retryPublish(): void {
  if (stopped || retryTimer !== undefined) return;
  retryTimer = setTimeout(() => {
    retryTimer = undefined;
    schedulePublish();
  }, Math.max(state.net === "offline" ? 10000 : 4000, pubBlockedUntil - Date.now()));
}

/** Called after every change: sends what changed, no faster than the gaps above. */
function schedulePublish(): void {
  if (stopped || pubTimer !== undefined) return;
  pubTimer = setTimeout(() => {
    pubTimer = undefined;
    if (stopped || !state.room) return;
    const now = Date.now();
    let again = false;
    const st = JSON.stringify(guestState());
    if (st !== lastState) {
      if (now - lastStateAt >= STATE_GAP_MS) {
        lastState = st;
        lastStateAt = now;
        publish(stateTopic(), st, () => {
          if (lastState === st) lastState = "";
          retryPublish();
        });
      } else again = true;
    }
    if (hostAlive()) {
      // a snapshot when its important part changed (2 s apart at most), or once a minute when only the phone count
      // or the queue length grew; nothing else is worth a message
      const snap = hostSnap();
      const shape = snapShape(snap);
      const nums = JSON.stringify([snap.ph, snap.nq]);
      const big = shape !== lastShape || !lastSnap;
      if (big || nums !== lastNums) {
        if (now - lastSnapAt >= (big ? SNAP_GAP_MS : COUNT_GAP_MS)) {
          const sn = JSON.stringify(snap);
          lastSnap = sn;
          lastShape = shape;
          lastNums = nums;
          lastSnapAt = now;
          publish(snapTopic(), sn, () => {
            if (lastSnap === sn) lastSnap = "";
            retryPublish();
          });
        } else again = true;
      }
    }
    if (again) schedulePublish();
  }, 700);
}

// --- Settings ----------------------------------------------------------------------------------------------------------
function applySettings(v: SettingsValues | null): void {
  if (!v) return;
  if (typeof v.language === "string" && (LANGS as readonly string[]).includes(v.language)) state.lang = v.language as Lang;
  if (typeof v.title === "string") state.title = clean(clean(v.title, 20).toUpperCase(), 20);
  if (typeof v.page === "string" && /^https:\/\/[^\s#]+$/.test(v.page.trim())) {
    const p = v.page.trim();
    state.page = p.endsWith("/") || p.endsWith(".html") ? p : p + "/";
  }
  if (typeof v.server === "string") {
    const sv = v.server.trim();
    if (/^https:\/\/[A-Za-z0-9.-]+(:\d+)?(\/[A-Za-z0-9._~-]+)*\/?$/.test(sv)) state.server = sv.endsWith("/") ? sv : sv + "/";
    else if (sv === "") state.server = DEFAULT_SERVER;
  }
  state.approve = v.approve !== false;
  const secs = Number(v.quiz_seconds);
  if (secs === 10 || secs === 20 || secs === 30) state.quizSeconds = secs;
  const ps = Number(v.poll_seconds);
  state.pollSeconds = ps === 30 || ps === 60 || ps === 120 ? ps : 0;
  state.auto = v.quiz_auto !== false;
  // two lists: the quiz's questions (with a right answer) and the poll's (a star there means nothing)
  const list = (g: unknown, key: string): Question[] => {
    const group = (g && typeof g === "object" ? g : {}) as Record<string, unknown>;
    const out: Question[] = [];
    for (let i = 1; i <= MAX_QUESTIONS; i++) {
      const q = parseQuestion(group[`${key}${i}`]);
      if (q) out.push(q);
    }
    return out;
  };
  state.quizQs = list(v.questions && typeof v.questions === "object" ? v.questions : v, "q");
  // settings saved by an older version have no poll list: the poll then uses the quiz's questions, as it used to
  state.pollQs = (v.poll_questions && typeof v.poll_questions === "object" ? list(v.poll_questions, "p") : state.quizQs).map((q) => ({ ...q, right: -1 }));
  useList();
}

/** The questions of the mode in play. */
function useList(): void {
  state.questions = state.mode === "quiz" ? state.quizQs : state.pollQs;
  if (state.qi >= state.questions.length) state.qi = 0;
}

// --- Main --------------------------------------------------------------------------------------------------------------
export function main(): void {
  restore();
  if (!state.room) state.room = newRoom();
  if (!state.pin) state.pin = newPin();
  save();
  // After a restart the phones are still on the page: count those seen in the last 5 minutes, but take votes and
  // messages only from now on.
  bootAt = Math.floor(Date.now() / 1000);
  since = String(bootAt - LOOK_BACK_S);

  let hintTimer: ReturnType<typeof setInterval> | undefined;
  let quizTimer: ReturnType<typeof setTimeout> | undefined;
  let goTimer: ReturnType<typeof setTimeout> | undefined; // redraws when the 3-2-1 ends
  let autoTimer: ReturnType<typeof setTimeout> | undefined; // the auto quiz's next step
  let wallTimer: ReturnType<typeof setInterval> | undefined;
  let unbind: (() => void) | undefined;

  const clearAuto = () => {
    if (autoTimer !== undefined) clearTimeout(autoTimer);
    autoTimer = undefined;
    state.nextAt = 0;
  };
  const clearRound = () => {
    if (quizTimer !== undefined) clearTimeout(quizTimer);
    if (goTimer !== undefined) clearTimeout(goTimer);
    quizTimer = goTimer = undefined;
    clearAuto();
  };

  const quit = () => {
    stopped = true;
    clearRound();
    if (pollTimer !== undefined) clearTimeout(pollTimer);
    if (pubTimer !== undefined) clearTimeout(pubTimer);
    if (retryTimer !== undefined) clearTimeout(retryTimer);
    retryTimer = undefined;
    pubTimer = undefined;
    onCommand = null;
    onVote = null;
    if (hintTimer !== undefined) clearInterval(hintTimer);
    if (wallTimer !== undefined) clearInterval(wallTimer);
    animate(false);
    pollTimer = hintTimer = wallTimer = undefined;
    if (unbind) unbind();
    unbind = undefined;
    save();
    device.DisplayClear({ application_name: APP }).catch(report);
  };

  const toLobby = () => {
    clearRound();
    state.mode = "lobby";
    state.showQr = false;
    redraw();
    schedulePoll(500);
  };

  const ready = (qi: number) => {
    clearRound();
    state.qi = isQuick() ? 0 : wrapN(qi, state.questions.length);
    state.phase = "ready";
    state.votes = {};
    state.showQr = false;
    redraw();
  };

  const openVote = () => {
    clearRound();
    state.votes = {};
    state.phase = "open";
    // a quiz question first shows 3-2-1: votes count from the end of it, and the timer starts there
    const wait = state.mode === "quiz" ? COUNTDOWN_S : 0;
    state.openAt = nowS() + wait;
    state.closeAt = 0;
    state.showQr = false;
    // after the 3-2-1, a vote that came in its last second may already make everyone: check it then
    if (wait > 0) goTimer = setTimeout(() => { goTimer = undefined; if (onVote) onVote(); redraw(); }, wait * 1000 + 50);
    const end = voteEnd();
    if (end > 0) {
      quizTimer = setTimeout(() => {
        quizTimer = undefined;
        if ((state.mode === "quiz" || state.mode === "poll") && state.phase === "open") closeVote();
      }, (end - nowS()) * 1000);
    }
    redraw();
    schedulePoll(1500);
  };

  const closeVote = () => {
    clearRound();
    state.phase = "closed";
    state.closeAt = nowS();
    scheduleAuto();
    redraw();
    schedulePoll(800); // one last look for votes sent just before
  };

  /** The auto quiz: the answer stays up a few seconds, then the scores, then the next question opens by itself. */
  const scheduleAuto = () => {
    clearAuto();
    if (!autoOn()) return;
    if (state.phase === "closed") {
      state.nextAt = nowS() + AUTO_ANSWER_S;
      autoTimer = setTimeout(() => {
        autoTimer = undefined;
        if (state.mode === "quiz" && state.phase === "closed") advance();
      }, AUTO_ANSWER_S * 1000);
    } else if (state.phase === "board" && !lastQuestion()) {
      state.nextAt = nowS() + AUTO_BOARD_S;
      autoTimer = setTimeout(() => {
        autoTimer = undefined;
        if (state.mode === "quiz" && state.phase === "board") advance();
      }, AUTO_BOARD_S * 1000);
    }
  };

  /** The next step after a closed vote, from START or OK on the bar, the organiser's "next", or the auto quiz. */
  const advance = () => {
    if (state.phase === "closed") {
      if (state.mode === "quiz") {
        clearAuto();
        state.phase = "board";
        scheduleAuto();
        redraw();
      } else ready(state.qi + 1);
    } else if (state.phase === "board") {
      const last = lastQuestion();
      if (last) {
        state.players = {}; // a new game: scores from zero, and the auto quiz on again if it was paused
        state.paused = false;
      }
      ready(last ? 0 : state.qi + 1);
      if (!last && autoOn()) openVote(); // the auto quiz goes straight to the next 3-2-1
    }
  };

  /** Into a mode, from the lobby or from the organiser's phone. */
  const enter = (mode: Mode) => {
    clearRound();
    state.mode = mode;
    useList();
    state.showQr = false;
    save();
    if (mode === "poll" || mode === "quiz") {
      if (mode === "quiz") {
        state.players = {};
        state.paused = false;
      }
      return ready(0);
    }
    redraw();
    schedulePoll(800);
  };

  // a vote closes as soon as every player has answered (the timer, if any, is the backstop)
  onVote = () => {
    if ((state.mode === "poll" || state.mode === "quiz") && state.phase === "open" && !counting() && count() > 0 && Object.keys(state.votes).length >= count()) closeVote();
  };

  /** The organiser's phone: the same actions as the bar's keys, by name. */
  onCommand = (cmd: Incoming) => {
    const c = typeof cmd.t === "string" && cmd.t ? cmd.t : "";
    const v = cmd.v;
    state.hostAt = Date.now();
    if (cmd.x !== "hello") state.cmdAt = state.hostAt;
    const m = state.mode;
    const voting = m === "poll" || m === "quiz";
    if (typeof cmd.at === "string" && cmd.at !== `${m}.${state.qi}.${state.phase}`) {
      lastSnap = ""; // the page acted on an older view: ignore it, and send it the real one
      redraw();
      return;
    }
    switch (typeof cmd.x === "string" ? cmd.x : "") {
      case "hello":
        lastSnap = ""; // send a fresh snapshot to the page that just opened
        break;
      case "mode":
        if (v === "lobby") toLobby();
        else if (typeof v === "string" && (MODES as string[]).includes(v) && v !== m) enter(v as Mode);
        break;
      case "q":
        if (voting && typeof v === "number" && Number.isInteger(v) && v >= 0 && v < state.questions.length) ready(v);
        break;
      case "open":
        if (voting && state.phase === "ready") openVote();
        break;
      case "close":
        if (voting && state.phase === "open") closeVote();
        break;
      case "next":
        if (voting && (state.phase === "closed" || state.phase === "board")) advance();
        break;
      case "auto":
        // pause or resume the auto quiz; resuming in the answer or the scores starts the countdown again
        if (typeof v === "boolean" && state.paused === v) {
          state.paused = !v;
          if (state.phase === "closed" || state.phase === "board") scheduleAuto();
        }
        break;
      case "qr":
        if (voting) state.showQr = typeof v === "boolean" ? v : !state.showQr;
        break;
      case "approve":
      case "skip": {
        // the page names the message it saw: by text and name, so a message that came in meanwhile is not taken instead
        const i = state.queue.findIndex((q) => q.t === c && (typeof cmd.n !== "string" || q.n === cmd.n));
        if (i >= 0) {
          const note = unqueue(i);
          if (cmd.x === "approve") {
            showNote(note);
            save();
          }
        }
        break;
      }
    }
    redraw();
  };

  const onInput = (event: unknown) => {
    const ev = event as { key?: string; action?: string; delta?: number };
    const key = ev.key || "";
    const turn = key === "encoder" ? (ev.delta || (ev.action === "counterclockwise" ? -1 : 1)) : 0;
    const long = ev.action === "long" && (key === "ok" || key === "start");
    if (key !== "encoder" && ev.action !== "short" && !long) return;
    const m = state.mode;
    if (m === "lobby") {
      if (key === "encoder") state.pick = wrapN(state.pick + (turn > 0 ? 1 : -1), MODES.length);
      else if (key === "ok" && long) state.mode = "confirm";
      else if (key === "start" && long) {
        state.mode = "host";
        checkAccount(); // the host screen shows what is left of today's messages
      }
      else if (key === "start" || key === "ok") return enter(MODES[state.pick]);
      else if (key === "back") return quit();
    } else if (m === "host") {
      if (!long && (key === "back" || key === "ok" || key === "start")) state.mode = "lobby";
    } else if (m === "confirm") {
      if (key === "ok" && ev.action === "short") {
        state.room = newRoom();
        state.pin = newPin();
        state.hostAt = 0;
        state.seen = {};
        state.wall = [];
        state.queue = [];
        since = String(Math.floor(Date.now() / 1000));
        save();
        state.mode = "lobby";
      } else if (key === "back") state.mode = "lobby";
    } else if (m === "poll" || m === "quiz") {
      if (key === "back") return toLobby();
      if (key === "encoder") {
        if (state.phase === "ready" && !isQuick()) return ready(state.qi + (turn > 0 ? 1 : -1));
        if (state.phase !== "board") state.showQr = !state.showQr;
      } else if (state.phase === "ready" && (key === "start" || key === "ok")) return openVote();
      else if (state.phase === "open" && (key === "ok" || key === "start")) return closeVote();
      else if ((state.phase === "closed" || state.phase === "board") && (key === "start" || key === "ok")) return advance();
    } else if (m === "wall") {
      if (key === "back") return toLobby();
      if (key === "encoder" && state.wall.length > 0) {
        state.wallAt = wrapN(state.wallAt + (turn > 0 ? 1 : -1), state.wall.length);
        state.wallShownAt = Date.now();
      }
      else if (key === "ok" && state.queue.length > 0) {
        showNote(unqueue(0));
        save();
      } else if (key === "start" && state.queue.length > 0) unqueue(0);
    }
    redraw();
  };

  unbind = listen("input", onInput);
  hintTimer = setInterval(() => {
    state.hint = !state.hint;
    redraw();
  }, 2500);
  wallTimer = setInterval(() => {
    // the wall shows its messages in turn when nobody turns the wheel
    if (state.mode === "wall" && state.wall.length > 1 && Date.now() - state.wallShownAt >= WALL_ROTATE_MS - 500) {
      state.wallAt = wrapN(state.wallAt + 1, state.wall.length);
      state.wallShownAt = Date.now();
      redraw();
    }
  }, WALL_ROTATE_MS);

  redraw();
  loadValues()
    .then((v) => {
      applySettings(v);
      redraw();
    })
    .catch(report)
    .then(() => {
      console.log(`Crowd: join link ${joinLink()}`); // the QR code's address, handy to test without a phone
      if (state.server !== DEFAULT_SERVER) console.log(`Crowd: ntfy server ${state.server}`);
      schedulePoll(300);
    });
}

main();
