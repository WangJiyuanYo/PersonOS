process.env.MOS_PREVIEW = '1';
await import('../desktop/pack.mjs');
await import('./welcome.mjs');
await import('./desktop.mjs');
await import('./flows.mjs');
