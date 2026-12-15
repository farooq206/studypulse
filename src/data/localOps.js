// Demo mode keeps everything in this browser (localStorage), so server writes are no-ops.
const noop = async () => {}
export const localOps = new Proxy({}, { get: () => noop })
