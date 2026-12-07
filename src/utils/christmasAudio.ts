// Holiday background music controller playing the site's MP3 soundtrack

type Listener = (playing: boolean) => void;

class ChristmasMusicBox {
  private audioEl: HTMLAudioElement | null = null;
  private playing = false;
  private userPaused = false;
  private listeners = new Set<Listener>();

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((fn) => fn(this.playing));
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public wasManuallyPaused(): boolean {
    return this.userPaused;
  }

  public toggle(): boolean {
    if (this.playing) {
      this.userPaused = true;
      this.stop();
      return false;
    }
    this.userPaused = false;
    this.start();
    return true;
  }

  public start() {
    if (this.playing) return;
    if (!this.audioEl) {
      this.audioEl = new Audio('/music/holiday-theme.mp3');
      this.audioEl.loop = true;
      this.audioEl.volume = 0.48;
    }
    this.playing = true;
    this.notify();
    void this.audioEl.play().catch(() => {
      this.playing = false;
      this.notify();
    });
  }

  public stop() {
    this.playing = false;
    if (this.audioEl) {
      this.audioEl.pause();
    }
    this.notify();
  }
}

export const musicBox = new ChristmasMusicBox();
