import { TRACKS } from "./game-data.ts";

export const musicCues = ["menu", ...TRACKS.map(track => track.id)];
type Playing = { id: string; source: AudioBufferSourceNode; gain: GainNode };

// Decode on demand. Reuse one unlocked context across the menu, WebXR and
// the race, even when transitions happen without another browser gesture.
export class RaceScore {
  private active?: Playing;
  private pending?: AbortController;
  private selected = "";
  private closed = false;

  private readonly context: AudioContext;
  private readonly bus: GainNode;
  constructor(context: AudioContext, bus: GainNode) {this.context=context;this.bus=bus;}

  async select(id: string) {
    if (this.closed || this.selected === id || !musicCues.includes(id)) return;
    this.selected = id;
    this.pending?.abort();
    if (id === this.active?.id) return;
    const controller = new AbortController();
    this.pending = controller;
    try {
      const response = await fetch(new URL(`audio/${id}.mp3`, document.baseURI), { signal: controller.signal });
      if (!response.ok) throw new Error(String(response.status));
      const bytes = await response.arrayBuffer();
      if (controller.signal.aborted) return;
      const context = this.context;
      const buffer = await context.decodeAudioData(bytes);
      if (controller.signal.aborted || this.closed) return;
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      gain.connect(this.bus);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      const now = context.currentTime;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(1, now + .58);
      source.start(now);
      const previous = this.active;
      this.active = { id, source, gain };
      if (previous) {
        const volume = previous.gain.gain;
        const current = volume.value;
        volume.cancelScheduledValues(now);
        volume.setValueAtTime(current, now);
        volume.linearRampToValueAtTime(0, now + .48);
        previous.source.stop(now + .5);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        this.selected = "";
        console.warn("Cannot load soundtrack", id, error);
      }
    }
  }

  dispose() {
    this.closed = true;
    this.pending?.abort();
    this.active?.source.stop();
    this.active = undefined;
  }
}
