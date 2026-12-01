// Web-shooter "thwip": a soft breath ("th"), a resonant whoosh that whips up in pitch
// ("wi") and a quick snap shut ("p"). Generated once into buffers so it plays through
// the Sound class like any loaded effect.
//
// To use your own recording instead, put a file you have the rights to at
// local-media/web-shoot.mp3 (or .wav / .ogg); it replaces the generated sound.

const VARIANTS = 4;
const DURATION = 0.13;
const CUSTOM_FILES = ['web-shoot.mp3', 'web-shoot.wav', 'web-shoot.ogg'];

function random(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) / 4294967296) * 2 - 1;
  };
}

function renderThwip(context, variant) {
  const rate = context.sampleRate;
  const length = Math.floor(DURATION * rate);
  const buffer = context.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);
  const noise = random(7717 + variant * 3301);
  const tone = 1 + (variant - (VARIANTS - 1) / 2) * 0.05;
  // Where the sound snaps shut, varied a little per take.
  const close = (0.085 + variant * 0.006) * (2 - tone);

  let breathLow = 0;
  let low = 0, band = 0;
  let peak = 0;
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    const n = noise();
    const progress = Math.min(t / close, 1);

    // "th": a soft breath of air leading in.
    breathLow += (n - breathLow) * (1 - Math.exp((-2 * Math.PI * 1800) / rate));
    const breath = breathLow * Math.min(t / 0.002, 1) * Math.exp(-t / 0.015) * 1.4;

    // "wi": a resonant whoosh whose pitch whips upward, giving the zippy "thwi-".
    const centre = (1300 + 4200 * progress * progress) * tone;
    const f = 2 * Math.sin((Math.PI * Math.min(centre, rate / 6)) / rate);
    low += f * band;
    const high = n - low - 0.22 * band;
    band += f * high;
    const rise = Math.min(Math.max(t - 0.004, 0) / 0.02, 1);
    // "p": a quick, click-free cut.
    const cut = 1 - Math.min(Math.max(t - close, 0) / 0.005, 1);
    const whip = band * rise * (0.6 + 0.4 * progress) * cut * 0.35;

    const sample = breath + whip;
    data[i] = sample;
    peak = Math.max(peak, Math.abs(sample));
  }
  for (let i = 0; i < length; i++) data[i] = (data[i] / peak) * 0.9;
  return buffer;
}

// Cut the silence around a recording so the shot sounds the moment E is pressed.
function trimSilence(context, buffer) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  const level = i => Math.max(...channels.map(data => Math.abs(data[i])));
  let peak = 0;
  for (let i = 0; i < buffer.length; i++) peak = Math.max(peak, level(i));
  const threshold = peak * 0.03;
  let start = 0;
  while (start < buffer.length - 1 && level(start) <= threshold) start++;
  let end = buffer.length - 1;
  while (end > start && level(end) <= threshold) end--;
  start = Math.max(0, start - Math.floor(buffer.sampleRate * 0.003));
  end = Math.min(buffer.length, end + Math.floor(buffer.sampleRate * 0.02));
  const trimmed = context.createBuffer(buffer.numberOfChannels, end - start, buffer.sampleRate);
  const fade = Math.min(trimmed.length, Math.floor(buffer.sampleRate * 0.01));
  channels.forEach((data, c) => {
    const out = trimmed.getChannelData(c);
    out.set(data.subarray(start, end));
    for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  });
  return trimmed;
}

async function loadCustom(context) {
  for (const name of CUSTOM_FILES) {
    try {
      const response = await fetch(`./local-media/${name}`);
      if (!response.ok) continue;
      return trimSilence(context, await context.decodeAudioData(await response.arrayBuffer()));
    } catch {
      // Try the next format.
    }
  }
  return null;
}

export function addThwip(sound, gain = 0.28, customGain = 0.2) {
  const context = sound.listener.context;
  sound.roles.thwip = { gain, ui: true };
  sound.buffers.thwip = Array.from({ length: VARIANTS }, (_, i) => renderThwip(context, i));
  loadCustom(context).then((custom) => {
    if (!custom) return;
    sound.roles.thwip = { gain: customGain, ui: true };
    sound.buffers.thwip = [custom];
  });
}
