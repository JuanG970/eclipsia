// Preload (node --import) that moves the clock of a server by SHIFT milliseconds, to rehearse the hours after the opening with a real build
const by = +(process.env.SHIFT || 0), D = Date; if (by) { globalThis.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + by); } static now() { return D.now() + by; } }; }
