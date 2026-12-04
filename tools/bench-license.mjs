#!/usr/bin/env node
import { generateKeyPairSync, createPrivateKey, sign } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      dir: { type: 'string' }, key: { type: 'string' }, request: { type: 'string' },
      workspace: { type: 'string' }, organization: { type: 'string' },
      expires: { type: 'string' }, perpetual: { type: 'boolean' }, help: { type: 'boolean' }
    }
  });
  const [command] = positionals;
  if (values.help || !command) {
    console.log([
      'BenchNext commercial issuer',
      '  bench-license.mjs keygen --dir /secure/offline/bench-issuer',
      '  bench-license.mjs issue --key PATH/issuer-private.pem --request activation.json --expires YYYY-MM-DD',
      '  bench-license.mjs issue --key PATH/issuer-private.pem --workspace ID --organization NAME --perpetual'
    ].join('\n'));
  } else if (command === 'keygen' && values.dir && positionals.length === 1) {
    const directory = resolve(values.dir);
    const privatePath = join(directory, 'issuer-private.pem');
    const publicPath = join(directory, 'issuer-public.pem');
    mkdirSync(directory, { mode: 0o700, recursive: true });
    if (existsSync(privatePath) || existsSync(publicPath)) throw new Error('Issuer keys already exist in this directory.');
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    writeFileSync(privatePath, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
    writeFileSync(publicPath, publicKey.export({ type: 'spki', format: 'pem' }), { mode: 0o644, flag: 'wx' });
    console.log('Issuer key created. Configure the application with ' + publicPath);
  } else if (command === 'issue' && values.key && positionals.length === 1) {
    const { workspace, organization } = values.request ? JSON.parse(readFileSync(values.request, 'utf8')) : values;
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(workspace ?? '') ||
        typeof organization !== 'string' || organization.length > 100 || organization.trim() !== organization || !organization) {
      throw new Error('A valid workspace ID and exact organization name are required.');
    }
    if (Boolean(values.perpetual) === Boolean(values.expires)) throw new Error('Specify one of --expires or --perpetual.');
    let expires = null;
    const issued = Date.now();
    if (values.expires) {
      const day = Date.parse(values.expires + 'T00:00:00Z');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(values.expires) || !Number.isFinite(day) ||
          new Date(day).toISOString().slice(0, 10) !== values.expires) throw new Error('Use a real calendar date in YYYY-MM-DD format.');
      expires = day + 86400000;
      if (expires <= issued) throw new Error('The license expiry is in the past.');
    }
    const key = createPrivateKey(readFileSync(values.key));
    if (key.asymmetricKeyType !== 'ed25519') throw new Error('The issuer key must be Ed25519.');
    const payload = Buffer.from(JSON.stringify({ product: 'benchnext', version: 1, workspace, organization, issued, expires })).toString('base64url');
    console.log(payload + '.' + sign(null, Buffer.from(payload), key).toString('base64url'));
  } else {
    throw new Error('Invalid command. Run with --help.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
