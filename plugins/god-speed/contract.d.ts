/** Who changed the switch: the user's prompt, the user's command, the user's press on the band, or the model's tool. */
export type GodSpeedWho = 'prompt' | 'command' | 'band' | 'model';

/** What the next main-chat prompt (or the running turn's next tool result) carries for the model. */
export type GodSpeedDue = 'law' | 'law-again' | 'lift' | null;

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
  due: GodSpeedDue;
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
