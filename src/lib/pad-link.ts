// A direct WebRTC connection from a phone to the screen it controls, so a jump
// takes a few milliseconds on the same Wi-Fi instead of a trip to the server.
// Convex carries the handshake, and carries the jumps too whenever this
// connection isn't up.

export type Signal = { id: string; sdp: string };

const CONFIG: RTCConfiguration = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
/** Send the handshake with the addresses found by then rather than wait for slow ones. */
const GATHER_MS = 1000;

export const randomId = () => Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 8)).join("");

const supported = () => typeof RTCPeerConnection !== "undefined";

function gathered(pc: RTCPeerConnection) {
  return new Promise<void>((resolve) => {
    if (pc.iceGatheringState === "complete") return resolve();
    const timer = setTimeout(resolve, GATHER_MS);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState !== "complete") return;
      clearTimeout(timer);
      resolve();
    });
  });
}

/** Calls `onChange` whenever the link goes up or down, and once with `false` if it dies. */
function watch(pc: RTCPeerConnection, channel: RTCDataChannel, onChange: (up: boolean) => void) {
  const report = () => onChange(isUp(pc, channel));
  pc.addEventListener("connectionstatechange", report);
  channel.addEventListener("open", report);
  channel.addEventListener("close", report);
}

const isUp = (pc: RTCPeerConnection, channel: RTCDataChannel) =>
  channel.readyState === "open" && pc.connectionState === "connected";

export type PadLink = {
  accept: (answer: Signal) => void;
  /** Sends a jump. False means it didn't go and needs another way there. */
  jump: () => boolean;
  close: () => void;
};

/** The phone's end. `onDead` fires once if the connection fails or the screen hangs up. */
export function openPadLink({ onOffer, onDead }: {
  onOffer: (offer: Signal) => void;
  onDead: (wasUp: boolean) => void;
}): PadLink | null {
  if (!supported()) return null;
  const id = randomId();
  const pc = new RTCPeerConnection(CONFIG);
  const channel = pc.createDataChannel("jumps");
  let closed = false;
  let wasUp = false;

  watch(pc, channel, (up) => {
    wasUp ||= up;
    if (closed || (pc.connectionState !== "failed" && channel.readyState !== "closed")) return;
    closed = true;
    pc.close();
    onDead(wasUp);
  });

  void (async () => {
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    if (!closed) onOffer({ id, sdp: pc.localDescription!.sdp });
  })().catch(() => undefined);

  return {
    accept(answer) {
      if (closed || answer.id !== id || pc.signalingState !== "have-local-offer") return;
      pc.setRemoteDescription({ type: "answer", sdp: answer.sdp }).catch(() => undefined);
    },
    jump() {
      if (closed || !isUp(pc, channel)) return false;
      channel.send("jump");
      return true;
    },
    close() {
      closed = true;
      pc.close();
    },
  };
}

/** The screen's end, answering one offer. Returns a function that hangs up. */
export function answerPadLink(offer: Signal, { onAnswer, onJump, onChange }: {
  onAnswer: (answer: Signal) => void;
  onJump: () => void;
  onChange: (up: boolean) => void;
}) {
  if (!supported()) return () => undefined;
  const pc = new RTCPeerConnection(CONFIG);
  let closed = false;

  pc.addEventListener("datachannel", ({ channel }) => {
    channel.addEventListener("message", () => {
      if (!closed) onJump();
    });
    const report = (up: boolean) => {
      if (!closed) onChange(up);
    };
    watch(pc, channel, report);
    report(isUp(pc, channel));
  });

  void (async () => {
    await pc.setRemoteDescription({ type: "offer", sdp: offer.sdp });
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    if (!closed) onAnswer({ id: offer.id, sdp: pc.localDescription!.sdp });
  })().catch(() => undefined);

  return () => {
    closed = true;
    pc.close();
  };
}
