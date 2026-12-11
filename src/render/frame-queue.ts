/** Bounded asynchronous GPU submission. rAF normally flushes the drawing buffer;
 * explicitly flush only on saturation, never force a flush/wait on every frame.
 * A queue of one quantizes throughput to display refresh intervals even when
 * CPU and GPU can overlap work. Keep the queue small and never block JS. */
export const MAX_GPU_FRAMES = 3;
export class GpuFrameQueue {
  private pending: WebGLSync[] = [];
  private supported = true;
  private flushed = false;

  reset() {
    // Called only on initial creation/context loss; old syncs are invalid.
    this.pending.length = 0;
    this.supported = true;
    this.flushed = false;
  }

  private disable(g: WebGL2RenderingContext) {
    for (const sync of this.pending) g.deleteSync(sync);
    this.pending.length = 0;
    this.supported = false;
    this.flushed = false;
  }

  canSubmit(g: WebGL2RenderingContext, limit: number): boolean {
    if (!this.supported) return !g.isContextLost();
    while (this.pending.length >= limit) {
      const state = g.clientWaitSync(this.pending[0], 0, 0);
      if (state === g.TIMEOUT_EXPIRED) {
        if (!this.flushed) { g.flush(); this.flushed = true; }
        return false;
      }
      if (state !== g.ALREADY_SIGNALED && state !== g.CONDITION_SATISFIED) {
        this.disable(g);
        return !g.isContextLost();
      }
      g.deleteSync(this.pending.shift()!);
      this.flushed = false;
    }
    return true;
  }

  afterSubmit(g: WebGL2RenderingContext) {
    if (!this.supported || g.isContextLost()) return;
    const sync = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sync) this.pending.push(sync);
    else this.disable(g);
    this.flushed = false;
  }
}
