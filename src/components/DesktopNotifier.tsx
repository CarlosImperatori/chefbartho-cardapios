"use client";

import { useEffect, useRef } from "react";

type Item = { id: string; client: string; action: string | null; at: number };

const ACTION_TEXT: Record<string, string> = {
  APROVOU: "aprovou o cardápio",
  REPROVOU: "reprovou o cardápio",
  ALTERACAO: "pediu uma alteração",
};

const STORAGE_KEY = "mf_notif_seen";

function loadSeen(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function saveSeen(set: Set<string>) {
  try {
    // Mantém as últimas 200 chaves para não crescer indefinidamente.
    const arr = [...set].slice(-200);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(arr));
  } catch {
    /* ignora */
  }
}

// Aviso desktop (canto do PC) quando o cliente responde (aprovou / reprovou /
// pediu alteração). Faz polling e usa a Web Notifications API do navegador.
export default function DesktopNotifier() {
  const firstPoll = useRef(true);

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return;

    // Pede permissão uma vez (o navegador exibe o pedido no canto).
    if (Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }

    let stopped = false;

    const poll = async () => {
      try {
        const res = await fetch("/api/notificacoes", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { items: Item[] };
        const seen = loadSeen();
        const fresh: Item[] = [];
        for (const it of data.items) {
          const key = `${it.id}:${it.at}`;
          if (!seen.has(key)) {
            fresh.push(it);
            seen.add(key);
          }
        }
        // Na primeira verificação só registra o que já existe (sem notificar),
        // para não disparar um monte ao abrir o sistema.
        if (!firstPoll.current && Notification.permission === "granted") {
          for (const it of fresh) {
            const texto = ACTION_TEXT[it.action ?? ""] ?? "respondeu o cardápio";
            const n = new Notification("Chef Barthô", {
              body: `${it.client} ${texto}.`,
              tag: `${it.id}:${it.at}`,
              icon: "/favicon.ico",
            });
            n.onclick = () => {
              window.focus();
              window.location.href = `/cardapios/${it.id}`;
            };
          }
        }
        firstPoll.current = false;
        saveSeen(seen);
      } catch {
        /* rede indisponível: tenta de novo no próximo ciclo */
      }
    };

    poll();
    const timer = setInterval(() => {
      if (!stopped) poll();
    }, 30000);

    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);

  return null;
}
