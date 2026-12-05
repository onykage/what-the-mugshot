const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const APP_VERSION = "1.2.0"; // keep in step with packaging/electron/package.json

// Bump when portraits in assets/characters/web change so browsers fetch the new files.
const PORTRAIT_VERSION = 2;

const characters = [
  "Mario", "Batman", "Spider-Man", "Mickey Mouse", "Sonic", "Homer Simpson",
  "Bart Simpson", "Marge Simpson", "Patrick Star", "SpongeBob", "Darth Vader",
  "Pikachu", "Bugs Bunny", "Shrek", "Scooby-Doo", "Wolverine", "Ms. Pac-Man",
  "Buzz Lightyear", "Woody", "Link", "Deadpool", "The Lorax", "The Cat in the Hat",
  "Stewie Griffin", "Peter Griffin", "Beavis as Cornholio", "Courage the Cowardly Dog",
  "Iron Man", "Toy Story Alien", "Jack Skellington"
].map((name, index) => ({
  name,
  id: slug(name),
  number: String(index + 1).padStart(2, "0"),
  selected: index < 20,
  image: `assets/characters/web/${slug(name)}.webp?v=${PORTRAIT_VERSION}`
}));

const $ = (selector) => document.querySelector(selector);
const screens = ["#setupScreen", "#handoffScreen", "#gameScreen", "#resultScreen", "#completeScreen"];
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const fillerWords = ["the", "in", "as", "a", "of"];
// Lineup draw speed: 3 runs the draw three times faster than the original timings.
const LINEUP_SPEED = 3;
const paced = (ms) => Math.round(ms / LINEUP_SPEED);
const state = {
  queue: [], round: 0, duration: 300, remaining: 300,
  running: false, timerId: null, endAt: 0, lastSecond: null,
  busy: false, skipLineup: false, waiters: [], flight: null,
  scores: { A: 0, B: 0 }, guessTime: { A: 0, B: 0 }, results: [], roles: null, showFaces: true, blindDraw: true, mode: "teams"
};

const pad = (value) => String(value).padStart(2, "0");
const sleep = (ms) => new Promise((resolve) => {
  const id = setTimeout(done, ms);
  function done() { clearTimeout(id); state.waiters = state.waiters.filter((w) => w !== done); resolve(); }
  state.waiters.push(done);
});

function initials(name) {
  return name.split(" ").filter((word) => !fillerWords.includes(word.toLowerCase())).map((word) => word[0]).join("").slice(0, 3);
}

// Words the describers may not say, beyond the words in the name: where the
// character comes from, and the giveaway details that would name them outright.
const taboo = {
  "Mario": ["Nintendo", "plumber", "mushroom", "overalls", "Luigi"],
  "Batman": ["DC", "Gotham", "bat", "cape", "Bruce Wayne"],
  "Spider-Man": ["Marvel", "spider", "web", "Peter Parker", "Avengers"],
  "Mickey Mouse": ["Disney", "mouse", "ears", "Minnie"],
  "Sonic": ["Sega", "hedgehog", "rings", "fast", "spikes"],
  "Homer Simpson": ["The Simpsons", "Springfield", "donut", "Bart", "Marge"],
  "Bart Simpson": ["The Simpsons", "Springfield", "skateboard", "Homer", "Marge"],
  "Marge Simpson": ["The Simpsons", "Springfield", "beehive", "Homer", "Bart"],
  "Patrick Star": ["SpongeBob", "Bikini Bottom", "starfish", "Nickelodeon"],
  "SpongeBob": ["SquarePants", "sponge", "Bikini Bottom", "Nickelodeon", "Patrick"],
  "Darth Vader": ["Star Wars", "Sith", "helmet", "lightsaber", "Jedi"],
  "Pikachu": ["Pokémon", "Nintendo", "electric", "Ash", "mouse"],
  "Bugs Bunny": ["Looney Tunes", "rabbit", "carrot", "Warner Bros"],
  "Shrek": ["DreamWorks", "ogre", "swamp", "Donkey", "Fiona"],
  "Scooby-Doo": ["dog", "Great Dane", "Mystery Machine", "Shaggy", "snack"],
  "Wolverine": ["X-Men", "Marvel", "claws", "Logan", "mutant"],
  "Ms. Pac-Man": ["arcade", "Namco", "ghost", "maze", "dots"],
  "Buzz Lightyear": ["Toy Story", "Pixar", "astronaut", "space", "Woody"],
  "Woody": ["Toy Story", "Pixar", "cowboy", "sheriff", "Buzz"],
  "Link": ["Zelda", "Nintendo", "Hyrule", "sword", "elf"],
  "Deadpool": ["Marvel", "X-Men", "mercenary", "Wade Wilson", "katana"],
  "The Lorax": ["Dr. Seuss", "trees", "Truffula", "Once-ler"],
  "The Cat in the Hat": ["Dr. Seuss", "Thing One", "Thing Two", "stripes"],
  "Stewie Griffin": ["Family Guy", "baby", "Peter", "Lois", "Brian"],
  "Peter Griffin": ["Family Guy", "Quahog", "Stewie", "Lois", "Brian"],
  "Beavis as Cornholio": ["Butt-Head", "MTV", "bunghole", "Mike Judge"],
  "Courage the Cowardly Dog": ["Cartoon Network", "dog", "scared", "Nowhere", "Eustace"],
  "Iron Man": ["Marvel", "Avengers", "Tony Stark", "armor", "suit"],
  "Toy Story Alien": ["Pixar", "claw", "antenna", "three eyes", "Buzz", "Woody"],
  "Jack Skellington": ["Nightmare Before Christmas", "Halloween", "skeleton", "skull", "Tim Burton"]
};

function offLimitWords(name) {
  const fromName = name.split(/[\s-]+/).map((word) => word.replace(/[^\w']/g, "")).filter((word) => word && !fillerWords.includes(word.toLowerCase()));
  const seen = new Set();
  return [...fromName, ...(taboo[name] || [])].filter((word) => {
    const key = word.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function watchImage(image, holder) {
  const show = () => holder.classList.add("has-image");
  image.addEventListener("load", show, { once: true });
  image.addEventListener("error", () => holder.classList.remove("has-image"), { once: true });
  if (image.complete && image.naturalWidth) show();
}

/* ---------------------------------------------------------------- Sound */

const sound = {
  context: null, master: null, sfx: null, musicVol: null, music: null,
  step: 0, nextTime: 0, tempo: 124, schedulerId: null
};

// Master, music and sound-effect levels (0-100) with on/off switches, remembered per browser.
const soundSettings = {
  master: { level: 80, on: true },
  music: { level: 70, on: true },
  sfx: { level: 80, on: true }
};
const busScale = { master: 1.25, music: .3, sfx: 1.25 };

try {
  const saved = JSON.parse(localStorage.getItem("mugshot-audio"));
  Object.keys(soundSettings).forEach((bus) => {
    const value = saved && saved[bus];
    if (!value) return;
    if (Number.isFinite(value.level)) soundSettings[bus].level = Math.min(100, Math.max(0, value.level));
    if (typeof value.on === "boolean") soundSettings[bus].on = value.on;
  });
  if (!saved && localStorage.getItem("mugshot-sound") === "off") soundSettings.master.on = false;
} catch { /* storage unavailable or malformed */ }

const busGain = (bus) => (soundSettings[bus].on ? busScale[bus] * soundSettings[bus].level / 100 : 0);

function applySound() {
  if (!sound.context) return;
  const t = sound.context.currentTime;
  sound.master.gain.setTargetAtTime(busGain("master"), t, .02);
  sound.musicVol.gain.setTargetAtTime(busGain("music"), t, .02);
  sound.sfx.gain.setTargetAtTime(busGain("sfx"), t, .02);
}

function saveSound() {
  try { localStorage.setItem("mugshot-audio", JSON.stringify(soundSettings)); } catch { /* storage unavailable */ }
}

function audio() {
  if (!sound.context) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return null;
    const ctx = sound.context = new Context();
    sound.master = ctx.createGain();
    sound.master.connect(ctx.destination);
    sound.sfx = ctx.createGain();
    sound.sfx.connect(sound.master);
    sound.musicVol = ctx.createGain();
    sound.musicVol.connect(sound.master);
    // Fades in and out when the round clock starts and stops.
    sound.music = ctx.createGain();
    sound.music.gain.value = 0;
    sound.music.connect(sound.musicVol);
    sound.master.gain.value = busGain("master");
    sound.sfx.gain.value = busGain("sfx");
    sound.musicVol.gain.value = busGain("music");
  }
  if (sound.context.state === "suspended") sound.context.resume();
  return sound.context;
}

const midi = (note) => 440 * 2 ** ((note - 69) / 12);

function tone(freq, start, duration, { type = "square", gain = .2, attack = .005, dest, slideTo } = {}) {
  const ctx = sound.context;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  amp.gain.setValueAtTime(.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + attack);
  amp.gain.exponentialRampToValueAtTime(.0001, start + duration);
  osc.connect(amp).connect(dest || sound.sfx);
  osc.start(start);
  osc.stop(start + duration + .02);
}

let noiseBuffer = null;
function noise(start, duration, { gain = .2, filter = "highpass", freq = 6000, q = 1, dest, sweepTo } = {}) {
  const ctx = sound.context;
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  const band = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  src.buffer = noiseBuffer;
  band.type = filter;
  band.frequency.setValueAtTime(freq, start);
  if (sweepTo) band.frequency.exponentialRampToValueAtTime(sweepTo, start + duration);
  band.Q.value = q;
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(.0001, start + duration);
  src.connect(band).connect(amp).connect(dest || sound.sfx);
  src.start(start);
  src.stop(start + duration + .02);
}

const sfx = {
  tick(pitch = 1) {
    if (!audio()) return;
    tone(1400 * pitch, sound.context.currentTime, .045, { gain: .12 });
  },
  shutter() {
    if (!audio()) return;
    const t = sound.context.currentTime;
    noise(t, .05, { gain: .5, freq: 3000 });
    noise(t + .07, .09, { gain: .35, freq: 2000 });
  },
  whoosh() {
    if (!audio()) return;
    const t = sound.context.currentTime;
    noise(t, .55, { gain: .35, filter: "bandpass", freq: 400, sweepTo: 3500, q: 2 });
  },
  vanish() {
    if (!audio()) return;
    const t = sound.context.currentTime;
    tone(1200, t, .5, { type: "sine", gain: .18, slideTo: 60 });
  },
  pop() {
    if (!audio()) return;
    tone(520, sound.context.currentTime, .12, { type: "triangle", gain: .25, slideTo: 1040 });
  },
  startTune() {
    if (!audio()) return;
    const t = sound.context.currentTime + .03;
    [60, 64, 67, 72, 67, 72].forEach((note, i) => tone(midi(note + 12), t + i * .085, .12, { gain: .16 }));
    for (let i = 0; i < 8; i += 1) noise(t + i * .06, .05, { gain: .12 + i * .02, filter: "bandpass", freq: 1800 });
    const hit = t + .55;
    [60, 64, 67, 72].forEach((note) => tone(midi(note + 12), hit, .7, { type: "sawtooth", gain: .09 }));
    tone(midi(36), hit, .7, { type: "square", gain: .2 });
    noise(hit, .35, { gain: .35, filter: "bandpass", freq: 1500 });
  },
  score() {
    if (!audio()) return;
    const t = sound.context.currentTime + .02;
    [72, 76, 79, 84].forEach((note, i) => tone(midi(note), t + i * .1, .35, { type: "triangle", gain: .3 }));
    [72, 76, 79, 84].forEach((note) => tone(midi(note + 12), t + .42, .9, { type: "square", gain: .07 }));
    noise(t + .42, .5, { gain: .2, freq: 7000 });
  },
  // Game-show wrong-answer buzzer: detuned low saws, distorted, hard on and hard off.
  buzzer() {
    if (!audio()) return;
    const ctx = sound.context;
    const t = ctx.currentTime + .01;
    const length = 1.15;
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i += 1) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 6); }
    shaper.curve = curve;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 2400;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(.42, t + .004);
    amp.gain.setValueAtTime(.42, t + length);
    amp.gain.linearRampToValueAtTime(0, t + length + .012);
    shaper.connect(lowpass).connect(amp).connect(sound.sfx);
    [[92, "sawtooth"], [97.5, "sawtooth"], [46, "square"], [138, "square"]].forEach(([freq, type]) => {
      const osc = ctx.createOscillator();
      const level = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      level.gain.value = .35;
      osc.connect(level).connect(shaper);
      osc.start(t);
      osc.stop(t + length + .03);
    });
  }
};

// Four-bar loop in A minor: Am  Am  F  G. Sixteen steps per bar.
const progression = [
  { root: 45, chord: [69, 72, 76] },
  { root: 45, chord: [69, 72, 76] },
  { root: 41, chord: [65, 69, 72] },
  { root: 43, chord: [67, 71, 74] }
];
const bassline = [0, null, 0, 12, null, 0, null, 10, 0, null, 0, 12, null, 3, 5, 7];
const leadSteps = { 0: 0, 3: 1, 6: 2, 10: 1, 12: 2, 14: 0 };

function playStep(step, time) {
  const bar = progression[Math.floor(step / 16) % progression.length];
  const s = step % 16;
  const urgent = document.body.classList.contains("is-urgent");
  const bus = sound.music;
  if (s % 4 === 0) tone(150, time, .22, { type: "sine", gain: .9, slideTo: 42, dest: bus });
  if (s === 4 || s === 12) noise(time, .16, { gain: .5, filter: "bandpass", freq: 1700, q: .8, dest: bus });
  if (s % 4 === 2 || urgent) noise(time, .04, { gain: .22, freq: 8000, dest: bus });
  const offset = bassline[s];
  if (offset !== null) tone(midi(bar.root + offset), time, .16, { type: "sawtooth", gain: .32, dest: bus });
  if (s in leadSteps) tone(midi(bar.chord[leadSteps[s]] + (urgent ? 12 : 0)), time, .14, { type: "square", gain: .1, dest: bus });
}

function scheduleMusic() {
  const ctx = sound.context;
  sound.tempo = document.body.classList.contains("is-urgent") ? 156 : 124;
  const stepLength = 60 / sound.tempo / 4;
  while (sound.nextTime < ctx.currentTime + .12) {
    playStep(sound.step, sound.nextTime);
    sound.nextTime += stepLength;
    sound.step = (sound.step + 1) % 64;
  }
}

function startMusic() {
  if (!audio() || sound.schedulerId) return;
  sound.music.gain.cancelScheduledValues(sound.context.currentTime);
  sound.music.gain.setValueAtTime(1, sound.context.currentTime);
  sound.nextTime = sound.context.currentTime + .05;
  sound.schedulerId = setInterval(scheduleMusic, 25);
  scheduleMusic();
}

function stopMusic({ fade = false } = {}) {
  clearInterval(sound.schedulerId);
  sound.schedulerId = null;
  if (!sound.context) return;
  const t = sound.context.currentTime;
  sound.music.gain.cancelScheduledValues(t);
  sound.music.gain.setValueAtTime(sound.music.gain.value, t);
  sound.music.gain.linearRampToValueAtTime(0, t + (fade ? .4 : .02));
}

function renderSoundControls() {
  Object.entries(soundSettings).forEach(([bus, { level, on }]) => {
    const row = document.querySelector(`.volume-row[data-bus="${bus}"]`);
    row.querySelector("input").value = level;
    row.querySelector("output").textContent = `${level}%`;
    row.querySelector(".mini-switch").setAttribute("aria-checked", String(on));
    row.classList.toggle("is-off", !on);
  });
  const master = soundSettings.master.on;
  $("#musicToggle").setAttribute("aria-pressed", String(master));
  $("#musicToggle").setAttribute("aria-label", master ? "Sound on" : "Sound off");
}

function setBus(bus, changes) {
  Object.assign(soundSettings[bus], changes);
  applySound();
  saveSound();
  renderSoundControls();
}

/* ---------------------------------------------------------------- Teams */

// "teams": Team A vs Team B. "duo": two players, one describes and the other draws and guesses.
const teamName = (team) => (state.mode === "duo" ? `Player ${team === "A" ? 1 : 2}` : `Team ${team}`);
const otherTeam = (team) => (team === "A" ? "B" : "A");

// Each round, flip a coin for which of the guessing team's two players draws.
function pickRoles() {
  const [drawer, guesser] = Math.random() < .5 ? ["Player 1", "Player 2"] : ["Player 2", "Player 1"];
  return { drawer, guesser };
}

/* ---------------------------------------------------------------- Pool */

function renderPool() {
  $("#characterPool").innerHTML = characters.map((character, index) => `
    <button class="character-card" data-index="${index}" type="button">
      <span class="card-photo wall-bg">
        <img src="${character.image}" alt="" loading="lazy">
        <span class="initials">${initials(character.name)}</span>
        <span class="booking-tag">${character.number}</span>
        <span class="card-back" aria-hidden="true">
          <span class="back-title">What the Mugshot</span>
          <span class="back-silhouette"><span>?</span></span>
        </span>
      </span>
      <span class="card-name">${character.name}</span>
    </button>`).join("");
  document.querySelectorAll(".character-card").forEach((card) => {
    watchImage(card.querySelector("img"), card.querySelector(".card-photo"));
  });
  syncPool();
  setFaces(state.showFaces);
}

const cardFor = (character) => document.querySelector(`.character-card[data-index="${characters.indexOf(character)}"]`);

function syncPool() {
  characters.forEach((character) => {
    const card = cardFor(character);
    card.classList.toggle("selected", character.selected);
    card.setAttribute("aria-pressed", String(character.selected));
  });
  const count = characters.filter((character) => character.selected).length;
  $("#selectedCount").textContent = count;
  $("#toggleAll").textContent = count === characters.length ? "Clear all" : "Select all";
  $("#roundCount").max = Math.max(2, count - (count % 2));
}

// The pool stays face down unless the host peeks, so nobody studies the suspects.
function setFaces(show) {
  state.showFaces = show;
  document.querySelectorAll(".character-card").forEach((card) => card.classList.toggle("face-down", !show));
  $("#toggleFaces").textContent = show ? "Hide faces" : "Show faces";
  $("#toggleFaces").setAttribute("aria-pressed", String(show));
}

function setBlindDraw(on) {
  state.blindDraw = on;
  $("#blindDraw").setAttribute("aria-checked", String(on));
  try { localStorage.setItem("mugshot-blind-draw", on ? "on" : "off"); } catch { /* storage unavailable */ }
}

const intros = {
  teams: "One team describes the suspect. The other team draws and guesses. Then the device changes hands.",
  duo: "One player describes the suspect. The other draws and guesses. Then you swap."
};

function setMode(mode) {
  state.mode = mode === "duo" ? "duo" : "teams";
  document.querySelectorAll(".mode-picker [data-mode]").forEach((button) => {
    button.setAttribute("aria-checked", String(button.dataset.mode === state.mode));
  });
  $("#intro").textContent = intros[state.mode];
  // How to play shows only the rules for the chosen player count.
  document.querySelectorAll("[data-rules]").forEach((el) => { el.hidden = el.dataset.rules !== state.mode; });
  $("#rulesMode").textContent = state.mode === "duo" ? "Rules for 2 players." : "Rules for 4 or more players, in two teams.";
  document.querySelectorAll(".score").forEach((el, i) => {
    const team = i === 0 ? "A" : "B";
    el.querySelector(".score-name").textContent = teamName(team);
    el.querySelector("b").dataset.short = state.mode === "duo" ? `P${i + 1}` : team;
  });
  try { localStorage.setItem("mugshot-mode", state.mode); } catch { /* storage unavailable */ }
}

function pop(card, delay = 0) {
  card.classList.remove("pop");
  card.style.animationDelay = `${delay}ms`;
  void card.offsetWidth;
  card.classList.add("pop");
}

async function shufflePool() {
  if (state.busy) return;
  state.busy = true;
  const size = characters.filter((character) => character.selected).length || 20;
  const chosen = new Set(shuffle(characters).slice(0, size));
  const before = characters.map((character) => character.selected);
  const frames = reducedMotion.matches ? 0 : 12;
  const cards = [...document.querySelectorAll(".character-card")];
  for (let frame = 0; frame < frames; frame += 1) {
    cards.forEach((card) => card.classList.toggle("selected", Math.random() < size / characters.length));
    sfx.tick(1 + frame / frames);
    await sleep(45 + frame * 7);
  }
  characters.forEach((character) => { character.selected = chosen.has(character); });
  syncPool();
  sfx.pop();
  characters.forEach((character, index) => {
    if (character.selected !== before[index] || character.selected) pop(cardFor(character), (index % 6) * 18 + Math.floor(index / 6) * 30);
  });
  state.busy = false;
}

/* ---------------------------------------------------------------- Lineup draw */

function cameraFlash() {
  const flash = document.createElement("div");
  flash.className = "flash";
  document.body.append(flash);
  flash.addEventListener("animationend", () => flash.remove());
  setTimeout(() => flash.remove(), 800);
}

async function flipCard(card, faceDown, delay, half = paced(130)) {
  const photo = card.querySelector(".card-photo");
  if (reducedMotion.matches) { card.classList.toggle("face-down", faceDown); return; }
  await sleep(delay);
  await photo.animate([{ transform: "rotateY(0)" }, { transform: "rotateY(90deg)" }], { duration: half, easing: "ease-in" }).finished;
  card.classList.toggle("face-down", faceDown);
  await photo.animate([{ transform: "rotateY(-90deg)" }, { transform: "rotateY(0)" }], { duration: half, easing: "ease-out" }).finished;
}

// Swap the cards' places in the grid and glide each one from where it was.
async function scramble(cards) {
  const first = new Map(cards.map((card) => [card, card.getBoundingClientRect()]));
  const markers = cards.map((card) => { const marker = document.createComment(""); card.before(marker); return marker; });
  shuffle(cards).forEach((card, i) => markers[i].replaceWith(card));
  if (reducedMotion.matches) return;
  const moves = cards.map((card) => {
    const from = first.get(card);
    const to = card.getBoundingClientRect();
    return card.animate(
      [{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) rotate(${Math.random() * 16 - 8}deg)` }, { transform: "none" }],
      { duration: paced(1040), easing: "cubic-bezier(.3, 1.3, .5, 1)" }
    ).finished;
  });
  sfx.whoosh();
  await Promise.all(moves);
}

function restorePool() {
  const pool = $("#characterPool");
  [...pool.children]
    .sort((a, b) => Number(a.dataset.index) - Number(b.dataset.index))
    .forEach((card) => { card.classList.remove("is-booked", "is-lit"); card.classList.toggle("face-down", !state.showFaces); pool.append(card); });
}

// The picked card leaves its slot, swells toward the middle of the screen,
// then shrinks away to nothing.
async function flyOut(card) {
  const photo = card.querySelector(".card-photo");
  const rect = photo.getBoundingClientRect();
  const flyer = photo.cloneNode(true);
  flyer.classList.add("flyer");
  // The copy leaves the card behind, so carry the face-down state with it.
  if (card.classList.contains("face-down")) flyer.classList.add("flyer--back");
  Object.assign(flyer.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  document.body.append(flyer);
  photo.style.visibility = "hidden";

  const dx = innerWidth / 2 - (rect.left + rect.width / 2);
  const dy = innerHeight * .57 - (rect.top + rect.height / 2);
  const scale = Math.min((innerHeight * .56) / rect.height, (innerWidth * .8) / rect.width);
  const at = (s, r) => `translate(${dx}px, ${dy}px) scale(${s}) rotate(${r}deg)`;

  const frames = reducedMotion.matches
    ? [{ opacity: 1 }, { opacity: 0 }]
    : [
        { transform: "translate(0, 0) scale(1) rotate(0deg)", easing: "cubic-bezier(.2, .8, .25, 1.15)" },
        { transform: at(scale, -4), offset: .45 },
        { transform: at(scale * 1.03, 2), offset: .62, easing: "cubic-bezier(.6, 0, .9, .4)" },
        { transform: at(0.001, 200), opacity: 1, offset: .98 },
        { transform: at(0.001, 200), opacity: 0 }
      ];
  sfx.whoosh();
  state.flight = flyer.animate(frames, { duration: reducedMotion.matches ? 400 : paced(1800), fill: "forwards" });
  if (!reducedMotion.matches) setTimeout(() => { if (!state.skipLineup) sfx.vanish(); }, paced(1100));
  try { await state.flight.finished; } catch { /* cancelled by skip */ }
  state.flight = null;
  flyer.remove();
  photo.style.visibility = "";
}

// Cards go face down and get scrambled first, so nobody learns who was picked.
async function runLineup(selected, count) {
  state.busy = true;
  state.skipLineup = false;
  const setup = $("#setupScreen");
  const overlay = $("#pickOverlay");
  const pool = [...selected];
  const queue = [];
  const cards = selected.map(cardFor);

  setup.classList.add("is-picking");
  document.body.classList.add("is-siren");
  $("#pickTotal").textContent = count;
  $("#pickNumber").textContent = 1;
  $("#pickName").textContent = "Shuffling the suspects";
  overlay.hidden = false;
  sfx.startTune();
  const faceUp = cards.filter((card) => !card.classList.contains("face-down"));
  if (state.blindDraw) faceUp.forEach((card) => card.classList.add("face-down"));
  else await Promise.all(faceUp.map((card, i) => flipCard(card, true, paced(i * 22))));
  await scramble(cards);
  await scramble(cards);
  document.body.classList.remove("is-siren");

  let lit = null;
  const light = (card) => { if (lit) lit.classList.remove("is-lit"); lit = card; if (card) card.classList.add("is-lit"); };

  for (let i = 0; i < count && !state.skipLineup; i += 1) {
    $("#pickNumber").textContent = i + 1;
    $("#pickName").textContent = "";
    const choice = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    const candidates = [...pool, choice].map(cardFor);
    const hops = reducedMotion.matches || candidates.length < 2 ? 0 : 11 + Math.floor(Math.random() * 5);
    let delay = paced(55);
    for (let hop = 0; hop < hops && !state.skipLineup; hop += 1) {
      let next;
      do { next = candidates[Math.floor(Math.random() * candidates.length)]; } while (next === lit);
      light(next);
      sfx.tick(1 + hop / 30);
      await sleep(delay);
      delay *= 1.17;
    }
    if (state.skipLineup) { pool.push(choice); break; }
    const card = cardFor(choice);
    light(card);
    cameraFlash();
    sfx.shutter();
    if (state.blindDraw) {
      $("#pickName").textContent = "Booked";
      await sleep(paced(380));
    } else {
      // Open draw: turn the pick over so everyone sees who was booked.
      await flipCard(card, false, 0, 180);
      $("#pickName").textContent = choice.name;
      await sleep(paced(900));
    }
    light(null);
    await flyOut(card);
    card.classList.add("is-booked");
    queue.push(choice);
  }

  if (queue.length < count) queue.push(...shuffle(pool).slice(0, count - queue.length));
  light(null);
  overlay.hidden = true;
  setup.classList.remove("is-picking");
  document.body.classList.remove("is-siren");
  restorePool();
  state.busy = false;
  return queue;
}

/* ---------------------------------------------------------------- Game */

function showScreen(selector) {
  screens.forEach((screen) => { $(screen).hidden = screen !== selector; });
  $("#scoreboard").hidden = selector === "#setupScreen";
  window.scrollTo(0, 0);
}

function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function formatTime(seconds) {
  const safe = Math.max(0, Math.ceil(seconds));
  return `${pad(Math.floor(safe / 60))}:${pad(safe % 60)}`;
}

const describingTeam = () => (state.round % 2 === 0 ? "A" : "B");
const guessingTeam = () => otherTeam(describingTeam());

function updateScores(bump) {
  $("#scoreA").textContent = state.scores.A;
  $("#scoreB").textContent = state.scores.B;
  if (bump) {
    const el = $(`.score--${bump.toLowerCase()}`);
    el.classList.remove("bump");
    void el.offsetWidth;
    el.classList.add("bump");
  }
}

function updateTimer() {
  const whole = Math.ceil(state.remaining);
  $("#timer").textContent = formatTime(state.remaining);
  $("#progressBar").style.transform = `scaleX(${Math.max(0, state.remaining / state.duration)})`;
  const urgent = state.running && state.duration > 20 && state.remaining > 0 && state.remaining <= 10;
  document.body.classList.toggle("is-urgent", urgent);
  if (urgent && whole !== state.lastSecond) sfx.tick(whole % 2 ? 1 : .75);
  state.lastSecond = whole;
}

function tick() {
  state.remaining = Math.max(0, (state.endAt - Date.now()) / 1000);
  updateTimer();
  if (state.remaining <= 0) finishRound("timeout");
}

function startClock() {
  clearInterval(state.timerId);
  state.running = true;
  state.endAt = Date.now() + state.remaining * 1000;
  state.timerId = setInterval(tick, 100);
  document.body.classList.remove("is-paused");
  $("#pauseTimer").textContent = "Pause";
  startMusic();
}

function pauseClock() {
  tick();
  clearInterval(state.timerId);
  state.running = false;
  document.body.classList.add("is-paused");
  document.body.classList.remove("is-urgent");
  $("#pauseTimer").textContent = "Resume";
  stopMusic();
}

function haltClock() {
  clearInterval(state.timerId);
  state.running = false;
  document.body.classList.remove("is-paused", "is-urgent");
  stopMusic();
}

function addHeightMarks(wall) {
  let marks = wall.querySelector(".height-marks");
  if (!marks) {
    marks = document.createElement("div");
    marks.className = "height-marks";
    marks.setAttribute("aria-hidden", "true");
    wall.prepend(marks);
    new ResizeObserver(() => addHeightMarks(wall)).observe(wall);
  }
  // Eight feet of wall, marked from the floor up, whatever the screen height.
  const foot = wall.clientHeight / 8;
  wall.style.setProperty("--foot", `${foot}px`);
  marks.innerHTML = Array.from({ length: 7 }, (_, k) => `<span style="bottom:${(k + 1) * foot}px">${k + 1}′</span>`).join("");
}

// Before each round: who holds the device, who draws, who guesses.
function showHandoff() {
  const describing = describingTeam();
  const guessing = guessingTeam();
  const duo = state.mode === "duo";
  state.roles = duo ? null : pickRoles();
  const screen = $("#handoffScreen");
  screen.dataset.team = describing.toLowerCase();
  $("#handoffRound").textContent = state.round + 1;
  $("#handoffTotal").textContent = state.queue.length;
  $("#handoffTitle").textContent = `${teamName(describing)} describes`;
  $("#describeTeam").textContent = teamName(describing);
  $("#guessTeam").textContent = teamName(guessing);
  $("#describeHint").textContent = duo
    ? `Only you see the suspect. Describe them so ${teamName(guessing)} can draw them and name them.`
    : "Only you see the suspect. Describe them so the drawer can sketch them and the guesser can name them.";
  $("#drawerName").textContent = duo ? teamName(guessing) : state.roles.drawer;
  $("#drawerJob").textContent = duo ? "draws and guesses" : "draws";
  $("#guesserLine").hidden = duo;
  if (!duo) $("#guesserName").textContent = state.roles.guesser;
  showScreen("#handoffScreen");
  sfx.pop();
  $("#revealSuspect").focus();
}

function loadRound() {
  const character = state.queue[state.round];
  const wall = $(".lineup-wall");
  const image = $("#portraitImage");
  state.remaining = state.duration;
  state.lastSecond = null;
  $("#roundNumber").textContent = state.round + 1;
  $("#roundTotal").textContent = state.queue.length;
  $("#describingNote").innerHTML = state.mode === "duo"
    ? `${teamName(describingTeam())} describes. <span class="note-roles"><b class="drawer">${teamName(guessingTeam())} draws and guesses.</b></span>`
    : `${teamName(describingTeam())} describes. <span class="note-roles">${teamName(guessingTeam())}: <b class="drawer">${state.roles.drawer} draws</b>, ${state.roles.guesser} guesses.</span>`;
  $("#characterName").textContent = character.name;
  $("#bookingNumber").textContent = `Booking no. ${character.number}`;
  $("#offLimits").innerHTML = offLimitWords(character.name).map((word) => `<li>${word}</li>`).join("");
  $("#portraitInitials").textContent = initials(character.name);
  $("#guessedIt").textContent = `${teamName(guessingTeam())} guessed it`;
  wall.classList.remove("has-image");
  image.onload = () => wall.classList.add("has-image");
  image.onerror = () => wall.classList.remove("has-image");
  image.src = character.image;
  image.alt = character.name;
  showScreen("#gameScreen");
  addHeightMarks(wall);
  const stage = $("#stage");
  stage.classList.remove("enter");
  void stage.offsetWidth;
  stage.classList.add("enter");
  cameraFlash();
  sfx.shutter();
  startClock();
  updateTimer();
}

// outcome: "guessed" | "timeout" | "skipped"
function finishRound(outcome) {
  if (!state.running && outcome === "timeout") return;
  // Clock time spent on this suspect; paused time never counts (endAt moves on resume).
  if (state.running) state.remaining = Math.max(0, (state.endAt - Date.now()) / 1000);
  haltClock();
  const character = state.queue[state.round];
  const guessing = guessingTeam();
  // Tie-breaker time: only correct guesses add time. Skips and timeouts add zero.
  const seconds = outcome === "guessed" ? Math.max(0, state.duration - state.remaining) : 0;
  state.results[state.round] = { character, guessing, outcome, seconds };
  if (outcome === "guessed") {
    state.scores[guessing] += 1;
    state.guessTime[guessing] += seconds;
    sfx.score();
    cameraFlash();
  } else if (outcome === "timeout") {
    sfx.buzzer();
  }
  updateScores(outcome === "guessed" ? guessing : null);

  const last = state.round >= state.queue.length - 1;
  const screen = $("#resultScreen");
  screen.dataset.outcome = outcome;
  screen.dataset.team = guessing.toLowerCase();
  $("#resultTitle").textContent = {
    guessed: `${teamName(guessing)} scores`,
    timeout: "Time’s up",
    skipped: "Skipped"
  }[outcome];
  const scorer = state.mode === "duo" ? teamName(guessing) : `${teamName(guessing)}’s ${state.roles.guesser}`;
  const verdict = outcome === "guessed" ? `${scorer} got it in ${formatDuration(seconds)}.` : "No point this round.";
  $("#resultCopy").textContent = `It was ${character.name}. ${verdict}`;
  $("#resultImage").src = character.image;
  $("#resultImage").alt = character.name;
  $("#nextRound").textContent = last ? "See who won" : `Pass the device to ${teamName(guessing)}`;
  showScreen("#resultScreen");
  $("#nextRound").focus();
}

// Readable guess time: "48s", "1:07", or "1:07.3" when tenths matter.
function formatDuration(seconds, precise = false) {
  const tenths = Math.round(seconds * 10) / 10;
  const whole = Math.floor(tenths);
  const text = whole < 60 ? `${whole}` : `${Math.floor(whole / 60)}:${pad(whole % 60)}`;
  const frac = precise ? `.${Math.round((tenths - whole) * 10)}` : "";
  return whole < 60 ? `${text}${frac}s` : `${text}${frac}`;
}

// Most points wins. Tied on points: the shorter total time for correct guesses wins.
function decideWinner() {
  const { A, B } = state.scores;
  if (A !== B) return { winner: A > B ? "A" : "B", byTime: false };
  const a = Math.round(state.guessTime.A * 10);
  const b = Math.round(state.guessTime.B * 10);
  if (a === b) return { winner: null, byTime: false };
  return { winner: a < b ? "A" : "B", byTime: true };
}

function showComplete() {
  const { A, B } = state.scores;
  const { winner, byTime } = decideWinner();
  $("#winnerTitle").textContent = winner ? `${teamName(winner)} wins` : "It’s a tie";
  const points = `${teamName("A")} ${A}, ${teamName("B")} ${B}.`;
  // Show tenths only when whole seconds would read as equal.
  const precise = Math.floor(state.guessTime.A) === Math.floor(state.guessTime.B);
  const times = `${teamName("A")} ${formatDuration(state.guessTime.A, precise)}, ${teamName("B")} ${formatDuration(state.guessTime.B, precise)}`;
  let copy = points;
  if (byTime) copy = `Tied at ${A} point${A === 1 ? "" : "s"} each. ${teamName(winner)} wins on guessing time: ${times}.`;
  else if (!winner && A > 0) copy = `${points} Total guessing time was identical too.`;
  $("#winnerCopy").textContent = copy;
  $("#completeScreen").dataset.team = winner ? winner.toLowerCase() : "";
  const lineup = $("#finalLineup");
  lineup.classList.add("wall-bg");
  lineup.innerHTML = state.results.map(({ character, guessing, outcome, seconds }, i) => `
    <figure style="animation-delay:${200 + i * 110}ms">
      <img src="${character.image}" alt="${character.name}">
      <figcaption>${character.name}<span class="${outcome === "guessed" ? `got-it got-it--${guessing.toLowerCase()}` : "missed"}">${outcome === "guessed" ? `${teamName(guessing)} +1 in ${formatDuration(seconds)}` : "No point"}</span></figcaption>
    </figure>`).join("");
  showScreen("#completeScreen");
  sfx.startTune();
  if (winner) document.body.classList.add("is-siren");
  setTimeout(() => document.body.classList.remove("is-siren"), 1600);
  $("#playAgain").focus();
}

async function startGame() {
  if (state.busy) return;
  const selected = characters.filter((character) => character.selected);
  const rounds = Math.floor(Number($("#roundCount").value));
  const minutes = Number($("#roundMinutes").value);
  const error = (message) => { $("#setupError").textContent = message; };
  if (!rounds || rounds < 2 || rounds % 2) return error("Pick an even number of suspects so both sides guess equally.");
  if (rounds > selected.length) return error(`The pool has ${selected.length} characters. Add more or play fewer suspects.`);
  if (!minutes || minutes <= 0) return error("Set the round length above zero minutes.");
  error("");
  audio();
  state.queue = await runLineup(selected, rounds);
  state.round = 0;
  state.results = [];
  state.scores = { A: 0, B: 0 };
  state.guessTime = { A: 0, B: 0 };
  state.duration = minutes * 60;
  updateScores();
  showHandoff();
}

/* ---------------------------------------------------------------- Wiring */

$("#characterPool").addEventListener("click", (event) => {
  const card = event.target.closest(".character-card");
  if (!card || state.busy) return;
  const character = characters[Number(card.dataset.index)];
  character.selected = !character.selected;
  syncPool();
  pop(card);
  sfx.tick(character.selected ? 1.2 : .8);
});

$("#toggleAll").addEventListener("click", () => {
  if (state.busy) return;
  const next = !characters.every((character) => character.selected);
  characters.forEach((character, index) => { character.selected = next; pop(cardFor(character), index * 12); });
  syncPool();
  sfx.pop();
});

document.querySelectorAll("[data-step]").forEach((button) => {
  button.addEventListener("click", () => {
    const input = $(`#${button.dataset.step}`);
    const next = Number(input.value) + Number(button.dataset.delta);
    input.value = Math.min(Number(input.max), Math.max(Number(input.min), next));
    sfx.tick(Number(button.dataset.delta) > 0 ? 1.15 : .85);
  });
});

$("#randomizePool").addEventListener("click", shufflePool);
$("#toggleFaces").addEventListener("click", () => { if (!state.busy) setFaces(!state.showFaces); });
$("#blindDraw").addEventListener("click", () => { if (!state.busy) setBlindDraw(!state.blindDraw); });
$("#startGame").addEventListener("click", startGame);
$("#skipPicks").addEventListener("click", () => {
  state.skipLineup = true;
  if (state.flight) state.flight.finish();
  [...state.waiters].forEach((wake) => wake());
});
$("#revealSuspect").addEventListener("click", loadRound);
$("#guessedIt").addEventListener("click", () => finishRound("guessed"));
$("#pauseTimer").addEventListener("click", () => state.running ? pauseClock() : startClock());
$("#skipRound").addEventListener("click", () => finishRound("skipped"));
$("#nextRound").addEventListener("click", () => {
  if (state.round >= state.queue.length - 1) return showComplete();
  state.round += 1;
  showHandoff();
});
// Leaving mid-game always asks first; the clock waits while the question is open.
const gameInProgress = () => $("#setupScreen").classList.contains("is-picking")
  || ($("#setupScreen").hidden && $("#completeScreen").hidden);
// A fresh load of this same page; works on a web server and inside the desktop app.
const backToStart = () => { window.location.reload(); };

function confirmEndGame() {
  const dialog = $("#confirmEnd");
  if (dialog.open) return;
  state.resumeAfterConfirm = state.running;
  if (state.running) pauseClock();
  dialog.showModal();
}

function keepPlaying() {
  const dialog = $("#confirmEnd");
  if (dialog.open) dialog.close();
  if (state.resumeAfterConfirm) startClock();
  state.resumeAfterConfirm = false;
}

// Rules and settings open from any screen; a running clock waits while they're up.
function openPanel(dialog) {
  if (dialog.open) return;
  state.resumeAfterPanel = state.running;
  if (state.running) pauseClock();
  dialog.showModal();
}

function closePanel(dialog) {
  if (dialog.open) dialog.close();
  if (state.resumeAfterPanel) startClock();
  state.resumeAfterPanel = false;
}

// Settings panel tabs: Settings and About. Arrow keys move between them.
const panelTabs = [...document.querySelectorAll('#settingsDialog [role="tab"]')];
function selectTab(tab) {
  panelTabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    $(`#${t.getAttribute("aria-controls")}`).hidden = !on;
  });
}
panelTabs.forEach((tab, i) => {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = panelTabs[(i + step + panelTabs.length) % panelTabs.length];
    selectTab(next);
    next.focus();
  });
});
$("#openSettings").addEventListener("click", () => selectTab(panelTabs[0]));

[["#rulesDialog", "#openRules", "#closeRules"], ["#settingsDialog", "#openSettings", "#closeSettings"], ["#downloadDialog", "#downloadNav", "#closeDownloads"]].forEach(([id, open, close]) => {
  const dialog = $(id);
  $(open).addEventListener("click", () => openPanel(dialog));
  $(close).addEventListener("click", () => closePanel(dialog));
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); closePanel(dialog); });
  dialog.addEventListener("click", (event) => { if (event.target === event.currentTarget) closePanel(dialog); });
});

document.querySelectorAll(".volume-row").forEach((row) => {
  const bus = row.dataset.bus;
  const range = row.querySelector("input");
  range.addEventListener("input", () => { audio(); setBus(bus, { level: Number(range.value) }); });
  range.addEventListener("change", () => { if (bus !== "music") sfx.tick(1.1); });
  row.querySelector(".mini-switch").addEventListener("click", () => {
    audio();
    setBus(bus, { on: !soundSettings[bus].on });
    if (bus !== "music" && soundSettings[bus].on) sfx.tick(1.1);
  });
});

// Desktop app only: host the game on the local network for phones (see packaging/electron/share.js).
const desktop = window.mugshotDesktop;

// Web on a computer only: the Download button. The site lists what's available and
// builds each zip on request (thesupergeek.com: app/api/games/[game]/downloads).
// Phones and tablets can't run the desktop apps, so they never see it.
const onPhoneOrTablet = () => {
  const ua = navigator.userAgent;
  return Boolean(navigator.userAgentData?.mobile)
    || /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua)
    || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) // iPadOS reports itself as a Mac
    || !matchMedia("(any-pointer: fine)").matches; // no mouse or trackpad at all
};

if (!desktop && location.protocol.startsWith("http") && !onPhoneOrTablet()) {
  // Relative to the game's folder (/games/what-the-mugshot/), so a site base path still works.
  const api = new URL("../../api/games/what-the-mugshot/downloads", document.baseURI);
  fetch(api, { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((list) => {
      if (!list || !Array.isArray(list.packages) || !list.packages.length) return;
      $("#downloadOptions").replaceChildren(...list.packages.map((item) => {
        const link = document.createElement("a");
        link.className = "download-option";
        link.href = `${api.pathname}/${encodeURIComponent(item.id)}`;
        link.download = "";
        const size = item.size ? `${Math.round(item.size / 1048576)} MB download` : "ZIP download";
        [["strong", item.label], ["span", item.detail], ["span", size]].forEach(([tag, text]) => {
          const el = document.createElement(tag);
          el.textContent = text;
          link.append(el);
        });
        return link;
      }));
      $("#downloadNav").hidden = false;
    })
    .catch(() => { /* offline, or not on the site: no download offered */ });
}
if (desktop) {
  $("#shareSection").hidden = false;
  const shareSwitch = $("#shareSwitch");
  const status = (text) => { $("#shareStatus").textContent = text; };
  const bare = (url) => url.replace(/^http:\/\//, "");

  shareSwitch.addEventListener("click", async () => {
    const turningOn = shareSwitch.getAttribute("aria-checked") !== "true";
    shareSwitch.disabled = true;
    if (turningOn) {
      status("Starting…");
      const result = await desktop.startSharing();
      if (result.ok) {
        $("#shareQr").src = result.qr;
        $("#shareLink").textContent = bare(result.url);
        $("#shareLink").href = result.url;
        $("#shareIp").textContent = result.address;
        $("#sharePort").textContent = result.port;
        $("#shareOther").hidden = !result.otherUrls.length;
        $("#shareOther").textContent = result.otherUrls.length
          ? `If that doesn't connect, try: ${result.otherUrls.map(bare).join(", ")}` : "";
        $("#shareCard").hidden = false;
        shareSwitch.setAttribute("aria-checked", "true");
        status("Sharing is on. It turns off when you close the app.");
      } else {
        status(`Couldn't start sharing: ${result.error}`);
      }
    } else {
      await desktop.stopSharing();
      $("#shareCard").hidden = true;
      shareSwitch.setAttribute("aria-checked", "false");
      status("Sharing is off.");
    }
    shareSwitch.disabled = false;
  });

  $("#shareCopy").addEventListener("click", async () => {
    await desktop.copyText($("#shareLink").href);
    $("#shareCopy").textContent = "Copied";
    setTimeout(() => { $("#shareCopy").textContent = "Copy link"; }, 1500);
  });
}

document.querySelectorAll(".mode-picker [data-mode]").forEach((button) => {
  button.addEventListener("click", () => { if (!state.busy) { setMode(button.dataset.mode); sfx.tick(1.1); } });
});

$("#keepPlaying").addEventListener("click", keepPlaying);
$("#confirmEndGame").addEventListener("click", backToStart);
$("#confirmEnd").addEventListener("cancel", (event) => { event.preventDefault(); keepPlaying(); });

$(".wordmark").addEventListener("click", (event) => {
  event.preventDefault();
  if (gameInProgress()) confirmEndGame();
  else backToStart();
});
$("#endGame").addEventListener("click", confirmEndGame);
$("#playAgain").addEventListener("click", () => showScreen("#setupScreen"));
$("#musicToggle").addEventListener("click", () => { audio(); setBus("master", { on: !soundSettings.master.on }); });

document.addEventListener("keydown", (event) => {
  if (event.code !== "Space" || $("#gameScreen").hidden || document.querySelector("dialog[open]")) return;
  event.preventDefault();
  if (event.repeat) return;
  state.running ? pauseClock() : startClock();
});

renderSoundControls();
$("#appVersion").textContent = `version ${APP_VERSION}`;
try { setMode(localStorage.getItem("mugshot-mode")); } catch { setMode("teams"); }
try { setBlindDraw(localStorage.getItem("mugshot-blind-draw") !== "off"); } catch { setBlindDraw(true); }
renderPool();
