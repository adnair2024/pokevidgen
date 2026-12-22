import { parseArgs } from 'node:util';
import { syncEncounters, syncSpecies } from './sync/pokeapi.js';
import { syncSets } from './sync/smogon.js';

const TARGETS = ['encounters', 'species', 'sets'] as const;
type Target = (typeof TARGETS)[number];

const { values } = parseArgs({
  options: {
    only: { type: 'string' },
    format: { type: 'string', multiple: true },
  },
});

const only = values.only as Target | undefined;
if (only && !TARGETS.includes(only)) {
  console.error(`--only must be one of: ${TARGETS.join(', ')}`);
  process.exit(1);
}
const run = (t: Target) => !only || only === t;

// A format becomes part of a cache file name and a URL, so only Smogon-style ids are accepted (gen1ou, gen9vgc2024regg).
const FORMAT = /^gen[1-9][a-z0-9]+$/;
const formats = values.format ?? ['gen1ou'];
const badFormat = formats.find((f) => !FORMAT.test(f));
if (badFormat !== undefined) {
  console.error(`--format "${badFormat}" is not a format id; use lowercase ids such as gen1ou or gen9ou`);
  process.exit(1);
}

if (run('encounters')) console.log(`encounters: fetched ${await syncEncounters()} new file(s)`);
if (run('species')) console.log(`species + sprites: fetched ${await syncSpecies()} new file(s)`);
if (run('sets')) {
  for (const format of formats) {
    console.log(`sets ${format}: ${(await syncSets(format)) ? 'fetched' : 'cached'}`);
  }
}
