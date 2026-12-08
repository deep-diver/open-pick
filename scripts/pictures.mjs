// Gives each use case its picture: the one its post brings when there is one, and otherwise one drawn from its prompt, for the use cases listed in config/pictures.json.
import { execFile } from 'node:child_process';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { ROOT, UA, expand, hub, loadOptionalJSON, repoPath } from './lib.mjs';
import * as fetchers from './sources.mjs';

const run = promisify(execFile);
const SIZE = { width: 1024, height: 1024 };
const SEED = 42;
const ROUTER = 'https://router.huggingface.co';
const LIMIT = 12 * 1024 * 1024;

async function download(url) {
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok || !/^image\/(?!svg)/.test(res.headers.get('content-type') || '')) {
      await res.body?.cancel();
      return null;
    }
    const reader = res.body.getReader();
    const chunks = [];
    let size = 0;
    for (; size < LIMIT; ) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
    // A file still going at the limit is a film or a model file, so it is left behind.
    if (size >= LIMIT) {
      await reader.cancel().catch(() => {});
      return null;
    }
    return Buffer.concat(chunks);
  } catch {
    return null;
  }
}

// Brings a picture down to 640 pixels as a JPEG, with scripts/shrink.py. Returns null when it is too small or not a picture, and 'missing' when Pillow is not installed.
export async function shrink(bytes, name) {
  const source = fileURLToPath(new URL(`data/pictures/${name}.download`, ROOT));
  const target = `${source}.jpg`;
  try {
    await writeFile(source, bytes);
    const { stdout } = await run(process.env.PYTHON || 'python3', [fileURLToPath(new URL('shrink.py', import.meta.url)), source, target]);
    const [width, height] = stdout.trim().split(/\s+/).map(Number);
    return { bytes: await readFile(target), width, height };
  } catch (error) {
    if ([3, 4].includes(error.code)) return null;
    if (/No module named ['"]PIL|ENOENT/.test(`${error.stderr}${error.message}`)) return 'missing';
    throw error;
  } finally {
    await Promise.all([source, target].map((path) => unlink(path).catch(() => {})));
  }
}

// Draws one picture through Hugging Face Inference Providers and returns its bytes.
// `mapping` is the provider entry of the model on the Hub, as in { provider: "fal-ai", providerId: "fal-ai/krea-2/turbo" }.
export async function drawBytes({ token, mapping, prompt, seed, router = ROUTER }) {
  // fal answers in one request with the address of the picture; the other providers have to be polled.
  if (mapping.provider !== 'fal-ai') throw new Error(`${mapping.provider} is not supported yet`);
  const res = await fetch(`${router}/fal-ai/${mapping.providerId}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA },
    body: JSON.stringify({ prompt, image_size: SIZE, output_format: 'jpeg', seed }),
    signal: AbortSignal.timeout(180_000),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${body.slice(0, 300)}`);
  const answer = JSON.parse(body);
  if (answer.has_nsfw_concepts?.[0]) throw new Error('the picture was flagged and left out');
  const url = answer.images?.[0]?.url;
  if (!url) throw new Error('no picture came back');
  return download(url);
}

async function providerOf(model) {
  const info = await hub(`/models/${repoPath(model)}?${expand(['inferenceProviderMapping'])}`);
  // The Hub keys the providers by name; an entry does not repeat its own name.
  return Object.entries(info.inferenceProviderMapping || {})
    .map(([provider, entry]) => ({ provider, ...entry }))
    .find((entry) => entry.status === 'live' && entry.task === 'text-to-image');
}

// An item gets `original` here: the address of the picture its post brought, null when the post brings none, and it stays undefined when the work could not be done, so that it is tried again.
// `data/pictures.json` is written here as it goes, so that what was saved survives a failure later on.
export async function savePictures(items, { token, model, style, undrawn = [], router = ROUTER, log = console.log }) {
  const output = (await loadOptionalJSON('data/pictures.json')) || { model, items: {} };
  const status = { fromPost: 0, none: 0, drawn: 0, failed: 0, later: 0, tool: true };
  // Pillow is checked once, with a few bytes that are no picture.
  if ((await shrink(Buffer.from('open-pick'), '.check')) === 'missing') return { ...status, tool: false, output };
  await mkdir(new URL('data/pictures/', ROOT), { recursive: true });
  const persist = () => writeFile(new URL('data/pictures.json', ROOT), `${JSON.stringify({ model: output.model, items: output.items }, null, 1)}\n`);
  for (const item of items) {
    if (item.summary === null || item.original !== undefined) continue;
    const name = item.id.replace(/[^\w.-]/g, '-');
    let found = null;
    for (const candidate of await fetchers.pictureCandidates(item)) {
      const bytes = await download(candidate.url);
      const shrunk = bytes && (await shrink(bytes, name));
      if (shrunk === 'missing') return { ...status, tool: false, output };
      if (!shrunk) continue;
      await writeFile(new URL(`data/pictures/${name}.jpg`, ROOT), shrunk.bytes);
      output.items[item.id] = { file: `pictures/${name}.jpg`, from: 'post', via: candidate.via, alt: candidate.alt, page: candidate.page, origin: candidate.url, width: shrunk.width, height: shrunk.height };
      item.original = candidate.url;
      found = candidate;
      break;
    }
    if (!found) item.original = null;
    status[found ? 'fromPost' : 'none'] += 1;
    log(found ? `[picture] ${item.id} from ${found.page}` : `[picture] ${item.id} has none in its post`);
  }
  await persist();
  // A use case whose post brings no picture gets a drawn one, newest first. One that is listed as undrawn, or that failed three times, is left without.
  const wanted = items
    .filter((item) => item.picture?.prompt && item.original === null && !output.items[item.id] && (item.drawTries || 0) < 3 && !undrawn.includes(item.id))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  if (!wanted.length) return { ...status, output };
  if (!token) {
    log(`[warn] ${wanted.length} pictures to draw, but HF_TOKEN is not set`);
    return { ...status, output };
  }
  const mapping = await providerOf(model);
  if (!mapping) throw new Error(`${model} has no live provider for text-to-image`);
  const deadline = Date.now() + 8 * 60_000;
  for (const [index, item] of wanted.entries()) {
    // What does not fit in the time left waits for the next run.
    if (Date.now() > deadline) {
      status.later = wanted.length - index;
      log(`[warn] ${status.later} pictures left for the next run`);
      break;
    }
    try {
      const prompt = `${item.picture.prompt} ${style}`;
      const bytes = await drawBytes({ token, mapping, prompt, seed: SEED, router });
      const shrunk = bytes && (await shrink(bytes, item.id.replace(/[^\w.-]/g, '-')));
      if (!shrunk) throw new Error('no usable picture came back');
      if (shrunk === 'missing') return { ...status, tool: false, output };
      const file = `pictures/${item.id.replace(/[^\w.-]/g, '-')}.jpg`;
      await writeFile(new URL(`data/${file}`, ROOT), shrunk.bytes);
      output.items[item.id] = { file, prompt, alt: item.picture.alt, width: shrunk.width, height: shrunk.height, seed: SEED, drawnAt: new Date().toISOString() };
      delete item.drawTries;
      status.drawn += 1;
      log(`[picture] ${item.id} drawn with ${model}`);
      await persist();
    } catch (error) {
      item.drawTries = (item.drawTries || 0) + 1;
      status.failed += 1;
      log(`[warn] picture for ${item.id} failed: ${String(error.message || error).slice(0, 160)}`);
    }
  }
  return { ...status, output };
}
