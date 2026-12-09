/** Who changed the switch: the user's prompt, the user's command, the user's press on the band, or the model's tool. */
export type GodSpeedWho = 'prompt' | 'command' | 'band' | 'model';

/** What the model last read about the switch in this chat; null before it was told anything. */
export type GodSpeedTold = 'on' | 'off' | null;

/** The switch for one chat. */
export type GodSpeed = {
  isOn: boolean;
  /** Milliseconds since the epoch of the last change; null before the first. */
  since: number | null;
  by: GodSpeedWho | null;
  /** The model's reason for its lift; null for every other change. */
  reason: string | null;
  /** The user's prompts god speed has carried since it went on. */
  requests: number;
  told: GodSpeedTold;
  /** Whether the law body is in the model's context; null after a compaction, until the context is read. */
  hasLaw: boolean | null;
  /** A compaction happened since the model was last told: what it knows went through a summary. */
  restate: boolean;
};

declare module 'claude-code' {
  interface PluginState {
    'god-speed': {
      /** The switch, kept with the transcript: resume and compaction bring it back, a new session and /clear start off. */
      switch: GodSpeed;
      /** The band's sweep frame; never kept. */
      frame: number;
    };
  }
}
