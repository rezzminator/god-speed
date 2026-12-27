/** Who changed the switch: the user's prompt, the user's command, the user's press on the band, or the model's tool. */
export type GodSpeedWho = 'prompt' | 'command' | 'band' | 'model';

/** How the model ended god speed: its work is done, a blocker stops it, the user lifted it in words, or the phrase was no order. */
export type GodSpeedStatus = 'resolved' | 'blocked' | 'lifted' | 'not-an-order';

/** What the model last read about the switch in this chat; null before it was told anything. */
export type GodSpeedTold = 'on' | 'off' | null;

/** One thing only the user can give, and what the work goes on with meanwhile. */
export type Need = { need: string; meanwhile?: string };

/** The switch for one chat. */
export type GodSpeed = {
  isOn: boolean;
  /** Milliseconds since the epoch of the last change; null before the first. */
  since: number | null;
  by: GodSpeedWho | null;
  /** The model's one line for its end, read beside `status`; null for every other change. */
  reason: string | null;
  /** How the model ended god speed; null for every other change, and for an end stored before the status existed. */
  status: GodSpeedStatus | null;
  /** The model ended god speed and the user has not prompted since: the band keeps the outcome. */
  isUnread: boolean;
  /** The user's prompts god speed has carried since it went on. */
  requests: number;
  told: GodSpeedTold;
  /** Whether the law body is in the model's context; null after a compaction, until the context is read. */
  hasLaw: boolean | null;
  /** A compaction happened since the model was last told: what it knows went through a summary. */
  restate: boolean;
  /** The board's path as the model was last told it; null before it was told one. */
  board: string | null;
  /** Milliseconds since the epoch the user closed the board's pane; null while they did not. */
  paneClosedAt: number | null;
  /** What only the user can give, as the model last listed it; shown over the board in the pane until it lists none. */
  needs: Need[];
  /** A compaction happened since the model last read `needs`: the list is told again. */
  needsRestate: boolean;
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
