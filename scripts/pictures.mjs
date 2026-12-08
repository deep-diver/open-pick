// Draws a picture for the use cases listed in config/pictures.json, from the prompt that the model wrote for each.
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { ROOT, UA, expand, hub, loadJSON, loadOptionalJSON, repoPath } from './lib.mjs';

const SIZE = { width: 1024, height: 1024 };
const SEED = 42;
const ROUTER = 'https://router.huggingface.co';

async function save(url, name) {
  const res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} while downloading the picture`);
  const bytes = Buffer.from(await res.arrayBuffer());
  // A JPEG starts with FF D8 and a PNG with 89 50; anything else is an error page.
  const type = bytes[0] === 0xff && bytes[1] === 0xd8 ? 'jpg' : bytes[0] === 0x89 && bytes[1] === 0x50 ? 'png' : null;
  if (!type) throw new Error(`The picture for ${name} is not an image`);
  const file = `pictures/${name}.${type}`;
  await mkdir(new URL('data/pictures/', ROOT), { recursive: true });
  await writeFile(new URL(`data/${file}`, ROOT), bytes);
  return file;
}

// Draws one picture through Hugging Face Inference Providers and returns where it was saved, relative to data/.
// `mapping` is the provider entry of the model on the Hub, as in { provider: "fal-ai", providerId: "fal-ai/krea-2/turbo" }.
export async function draw({ token, router, mapping, prompt, seed, name }) {
  // fal answers in one request with the address of the picture; the other providers have to be polled.
  if (mapping.provider !== 'fal-ai') throw new Error(`${mapping.provider} is not supported yet`);
  const res = await fetch(`${router}/fal-ai/${mapping.providerId}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA },
    body: JSON.stringify({ prompt, image_size: SIZE, output_format: 'jpeg', seed }),
    signal: AbortSignal.timeout(180_000),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${name}: ${body.slice(0, 300)}`);
  const answer = JSON.parse(body);
  if (answer.has_nsfw_concepts?.[0]) throw new Error(`The picture for ${name} was flagged and left out`);
  const url = answer.images?.[0]?.url;
  if (!url) throw new Error(`No picture came back for ${name}`);
  return save(url, name);
}

async function main() {
  const token = process.env.HF_TOKEN;
  if (!token) throw new Error('HF_TOKEN is not set');
  const config = await loadJSON('config/pictures.json');
  const model = process.env.IMAGE_MODEL || config.model;
  const useCases = (await loadOptionalJSON('data/use-cases.json'))?.items || [];
  const variants = Number(process.env.PICTURE_VARIANTS) || 1;
  const output = (await loadOptionalJSON('data/pictures.json')) || { model, items: {} };
  const listed = config.draw.flatMap((id) => {
    const useCase = useCases.find((item) => item.id === id);
    return useCase?.picture?.prompt ? [{ id, prompt: useCase.picture.prompt, alt: useCase.picture.alt }] : [];
  });
  // Several variants are drawn to choose from by hand, so they are saved as <id>-<n> and not listed.
  // Otherwise a use case that already has a picture is skipped, so a second run costs nothing.
  const items = variants > 1 ? listed : listed.filter((item) => !output.items[item.id]);
  if (!items.length) return console.log('Every listed use case already has a picture');
  const info = await hub(`/models/${repoPath(model)}?${expand(['inferenceProviderMapping'])}`);
  // The Hub keys the providers by name; an entry does not repeat its own name.
  const mapping = Object.entries(info.inferenceProviderMapping || {})
    .map(([provider, entry]) => ({ provider, ...entry }))
    .find((entry) => entry.status === 'live' && entry.task === 'text-to-image');
  if (!mapping) throw new Error(`${model} has no live provider for text-to-image`);
  for (const item of items) {
    const prompt = `${item.prompt} ${config.style}`;
    if (variants > 1) {
      for (let n = 1; n <= variants; n++) console.log(`Drew ${await draw({ token, router: ROUTER, mapping, prompt, seed: SEED + n - 1, name: `${item.id}-${n}` })}`);
      continue;
    }
    const file = await draw({ token, router: ROUTER, mapping, prompt, seed: SEED, name: item.id });
    output.items[item.id] = { file, prompt, alt: item.alt, seed: SEED, drawnAt: new Date().toISOString() };
    // Saved after each picture, so a failed one never makes the next run draw the earlier ones again.
    await writeFile(new URL('data/pictures.json', ROOT), `${JSON.stringify(output, null, 1)}\n`);
    console.log(`Drew ${file}`);
  }
}

// The guard keeps `draw` importable, so it can be checked against a stand-in for the router.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
