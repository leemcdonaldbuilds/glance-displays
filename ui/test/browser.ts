// Just enough of a browser for live.ts to load outside one. Import this before it.
Object.assign(globalThis, { window: {}, location: { search: '?os=windows' }, document: { documentElement: { dataset: {} } } });
