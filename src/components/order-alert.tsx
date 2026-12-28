import { useCallback, useEffect, useRef, useState } from "react";

export function useOrderAlert() {
  const context = useRef<AudioContext | null>(null);
  const mutedRef = useRef(false);
  const [muted, setMuted] = useState(false);
  const [ready, setReady] = useState(false);
  const [unread, setUnread] = useState(false);
  const activate = async () => {
    try {
      const audio = context.current ?? new AudioContext();
      context.current = audio;
      await audio.resume();
      setReady(audio.state === "running");
    } catch {
      setReady(false);
    }
  };
  const notify = useCallback(() => {
    setUnread(true);
    const audio = context.current;
    if (mutedRef.current || !audio || audio.state !== "running") {
      if (!audio || audio.state !== "running") setReady(false);
      return;
    }
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.frequency.value = 740;
    gain.gain.setValueAtTime(0.08, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.3);
    tone.connect(gain);
    gain.connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + 0.3);
  }, []);
  useEffect(
    () => () => {
      if (context.current) void context.current.close();
    },
    [],
  );
  const toggleMute = () => {
    mutedRef.current = !mutedRef.current;
    setMuted(mutedRef.current);
  };
  return { notify, activate, muted, ready, unread, toggleMute, dismiss: () => setUnread(false) };
}

export function OrderAlert({ alert }: { alert: ReturnType<typeof useOrderAlert> }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-luxury-border-subtle p-3">
      {alert.unread && (
        <button type="button" className="fp-button-secondary" onClick={alert.dismiss}>
          Novo pedido recebido · dispensar aviso
        </button>
      )}
      {!alert.ready && !alert.muted && (
        <button type="button" className="fp-button-secondary" onClick={() => void alert.activate()}>
          Clique aqui para ativar o som
        </button>
      )}
      <button type="button" className="fp-button-secondary" onClick={alert.toggleMute}>
        {alert.muted ? "Reativar som" : "Silenciar som"}
      </button>
      {alert.muted && !alert.ready && (
        <button type="button" className="fp-button-secondary" onClick={() => void alert.activate()}>
          Preparar áudio
        </button>
      )}
    </div>
  );
}
