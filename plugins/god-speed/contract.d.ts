/** Who changed the switch: the user's prompt, the user's command, the user's press on the band, or the model's tool. */
export type GodSpeedWho = 'prompt' | 'command' | 'band' | 'model';

/** How the model ended god speed: its work is done, a blocker stops it, the user lifted it in words, or the phrase was no order. */
export type GodSpeedStatus = 'resolved' | 'blocked' | 'lifted' | 'not-an-order';

/** What the model last read about the switch in this chat; null before it was told anything. */
export type GodSpeedTold = 'on' | 'off' | null;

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
};

export type GodSpeedStickyKind = 'question' | 'thread';

/** One item the model pinned for the user: a question it would have asked, or an open thread only the user can close. */
export type GodSpeedStickyItem = {
  /** Increasing per chat, shown S1, S2…; never reused after a removal. */
  id: number;
  kind: GodSpeedStickyKind;
  text: string;
  /** For a question: what the model went with meanwhile and how to flip it. */
  ruling?: string;
  /** Milliseconds since the epoch it was pinned. */
  at: number;
};

/** The sticky for one chat: its open items, oldest first, and the id the next one takes. */
export type GodSpeedSticky = { next: number; items: GodSpeedStickyItem[] };

declare module 'claude-code' {
  interface PluginState {
    'god-speed': {
      /** The switch, kept with the transcript: resume and compaction bring it back, a new session and /clear start off. */
      switch: GodSpeed;
      /** The sticky, kept with the transcript like the switch: resume and compaction bring it back, a new session and /clear start empty. */
      sticky: GodSpeedSticky;
      /** The band's sweep frame; never kept. */
      frame: number;
    };
  }
}
