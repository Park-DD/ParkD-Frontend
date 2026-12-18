const ttl = 24 * 60 * 60 * 1000;
const keys = ['cars','viewport'];
const maxChunks = 128;

// One active account per installation. Serialize cleanup with pending writes.
// Publish metadata last so a partial write cannot be restored as a valid pin.
export function createLocationCache(store, now = Date.now) {
  let tail = Promise.resolve();
  let active;
  function enqueue(action) {
    const result = tail.then(action);
    tail = result.catch(() => {});
    return result;
  }
  const key = kind => 'parkd.v2.' + kind;
  async function clear(kind) {
    const name = key(kind);
    const raw = await store.get(name);
    if (!raw) return;
    let count;
    try { count = JSON.parse(raw).count; } catch { count = maxChunks; }
    if (!Number.isInteger(count) || count < 0 || count > maxChunks) count = maxChunks;
    for (let i = 0; i < count; i++) await store.remove(name + '.' + i);
    await store.remove(name);
  }
  async function read(kind, user) {
    const name = key(kind);
    const raw = await store.get(name);
    if (!raw) return null;
    let meta;
    try { meta = JSON.parse(raw); } catch { /* discard invalid metadata */ }
    if (!user || meta?.user !== user || !Number.isFinite(meta.at) || meta.at > now() ||
        now() - meta.at >= ttl || !Number.isInteger(meta.count) || meta.count < 1 ||
        meta.count > maxChunks || meta.pending) {
      await clear(kind);
      return null;
    }
    let data = '';
    for (let i = 0; i < meta.count; i++) {
      const part = await store.get(name + '.' + i);
      if (part == null) { await clear(kind); return null; }
      const chunk = JSON.parse(part);
      if (chunk.user !== user || chunk.at !== meta.at || typeof chunk.data !== 'string') return null;
      data += chunk.data;
    }
    return data;
  }
  return {
    activate(user) {
      active = user;
      return enqueue(async () => {
        await Promise.all([store.cleanup(), ...keys.map(kind => read(kind,user))]);
      });
    },
    read(kind,user) {
      return enqueue(() => user && user === active ? read(kind,user) : null);
    },
    write(kind,user,value) {
      return enqueue(async () => {
        if (!user || user !== active) return;
        await clear(kind);
        const chunks = value.match(/[\s\S]{1,200}/gu) || [];
        if (!chunks.length || chunks.length > maxChunks) return;
        const meta = { user, at:now(), count:chunks.length };
        const name = key(kind);
        await store.set(name,JSON.stringify({...meta,pending:true}));
        for (let i = 0; i < chunks.length; i++) await store.set(name+'.'+i,JSON.stringify({user,at:meta.at,data:chunks[i]}));
        await store.set(name,JSON.stringify(meta));
      });
    },
  };
}
