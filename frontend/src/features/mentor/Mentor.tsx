/**
 * AI mentor chat. Every message goes to our own backend (POST /api/mentor/chat);
 * this page never contacts an AI provider and holds no API key.
 */
import { Mic, Plus, RotateCw, Send, Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Badge, Disclaimer, PageHeader } from "../../components/ui/Display";
import { useToast } from "../../components/ui/Overlays";
import { useErrorMessage } from "../../components/ui/States";
import { useAsync } from "../../hooks/useAsync";
import { useI18n } from "../../localization/I18nProvider";
import { mentorApi } from "../../services/api";
import type { ApiError } from "../../services/apiClient";
import type { MentorMessage } from "../../types/api";

const SUGGESTIONS = ["budget", "emergency", "interest", "credit", "fraud"];
const MAX_LENGTH = 2000;

function ChatBubble({
  message,
  onSpeak,
}: {
  message: MentorMessage;
  onSpeak?: (text: string) => void;
}) {
  const { t } = useI18n();
  const mine = message.role === "user";
  return (
    <li className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-3 md:max-w-[70%] ${
          mine
            ? "rounded-ee-md bg-primary text-white"
            : "rounded-es-md border border-border bg-surface"
        }`}
      >
        {/* The speaker is announced in words for screen readers. */}
        <span className="sr-only">{mine ? t("mentor.you") : t("mentor.name")}: </span>
        <p className="whitespace-pre-wrap">{message.content}</p>
        {!mine && onSpeak && (
          <button
            type="button"
            onClick={() => onSpeak(message.content)}
            className="mt-2 flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary"
          >
            <Volume2 size={16} aria-hidden="true" />
            {t("mentor.listen")}
          </button>
        )}
      </div>
    </li>
  );
}

/** Records audio with the browser's MediaRecorder and hands back the clip. */
function useRecorder(onClip: (clip: Blob) => void, onError: () => void) {
  const [recording, setRecording] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const instance = new MediaRecorder(stream);
      instance.ondataavailable = (event) => chunks.push(event.data);
      instance.onstop = () => {
        stream.getTracks().forEach((track) => track.stop()); // release the microphone
        onClip(new Blob(chunks, { type: instance.mimeType }));
      };
      instance.start();
      recorder.current = instance;
      setRecording(true);
    } catch {
      onError();
    }
  }

  function stop() {
    recorder.current?.stop();
    setRecording(false);
  }

  return { recording, start, stop };
}

export function Mentor() {
  const { t } = useI18n();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const status = useAsync((signal) => mentorApi.status(signal));
  const conversations = useAsync((signal) => mentorApi.conversations(signal));

  const [conversationId, setConversationId] = useState<string | undefined>();
  const [messages, setMessages] = useState<MentorMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  // The text of a message that failed to send, kept so the user can retry it.
  const [failed, setFailed] = useState<{ text: string; reason: string } | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const restored = useRef(false);

  // Open the most recent conversation once, so history is there on arrival.
  useEffect(() => {
    const latest = conversations.data?.[0];
    if (latest && !restored.current) {
      restored.current = true;
      openConversation(latest.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations.data]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages, sending]);

  async function openConversation(id: string) {
    setLoadingHistory(true);
    setFailed(null);
    try {
      const conversation = await mentorApi.conversation(id);
      setConversationId(conversation.id);
      setMessages(conversation.messages);
    } catch (error) {
      toast(errorMessage(error as ApiError), "error");
    } finally {
      setLoadingHistory(false);
    }
  }

  function newConversation() {
    restored.current = true;
    setConversationId(undefined);
    setMessages([]);
    setFailed(null);
  }

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setFailed(null);
    setInput("");
    // Show the user's message immediately; the server copy replaces it on success.
    const pending: MentorMessage = {
      id: -Date.now(),
      role: "user",
      content: trimmed,
      provider: null,
      created_at: new Date().toISOString(),
    };
    setMessages((list) => [...list, pending]);
    try {
      const response = await mentorApi.chat(trimmed, conversationId);
      setConversationId(response.conversation_id);
      setMessages((list) => [
        ...list.filter((message) => message.id !== pending.id),
        response.user_message,
        response.reply,
      ]);
      if (!conversationId) conversations.reload();
    } catch (error) {
      setMessages((list) => list.filter((message) => message.id !== pending.id));
      setFailed({ text: trimmed, reason: errorMessage(error as ApiError) });
    } finally {
      setSending(false);
    }
  }

  const recorder = useRecorder(
    async (clip) => {
      setTranscribing(true);
      try {
        const { text } = await mentorApi.transcribe(clip);
        setInput((current) => (current ? `${current} ${text}` : text));
      } catch (error) {
        toast(errorMessage(error as ApiError), "error");
      } finally {
        setTranscribing(false);
      }
    },
    () => toast(t("mentor.micDenied"), "error"),
  );

  async function speak(text: string) {
    try {
      const audio = await mentorApi.speak(text);
      await new Audio(`data:${audio.mime_type};base64,${audio.audio_base64}`).play();
    } catch (error) {
      toast(errorMessage(error as ApiError), "error");
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    send(input);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends, Shift+Enter makes a new line.
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send(input);
    }
  }

  const voice = status.data?.voice_available ?? false;
  const empty = messages.length === 0 && !loadingHistory;

  return (
    <div className="mx-auto flex max-w-3xl flex-col">
      <PageHeader
        title={t("mentor.title")}
        subtitle={t("mentor.subtitle")}
        action={
          <Button variant="secondary" icon={<Plus size={18} aria-hidden="true" />} onClick={newConversation}>
            {t("mentor.newChat")}
          </Button>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {status.data?.demo_mode && <Badge tone="warning">{t("mentor.demoBadge")}</Badge>}
        {status.data && !status.data.demo_mode && <Badge tone="success">{t("mentor.liveBadge")}</Badge>}
      </div>
      {status.data?.demo_mode && <p className="notice notice--warning mb-3">{t("mentor.demoNotice")}</p>}
      <Disclaimer>{t("mentor.disclaimer")}</Disclaimer>

      {(conversations.data?.length ?? 0) > 1 && (
        <label className="mt-4 block">
          <span className="field__label">{t("mentor.history")}</span>
          <select
            className="field__control"
            value={conversationId ?? ""}
            onChange={(event) =>
              event.target.value ? openConversation(event.target.value) : newConversation()
            }
          >
            <option value="">{t("mentor.newChat")}</option>
            {conversations.data!.map((conversation) => (
              <option key={conversation.id} value={conversation.id}>
                {conversation.title}
              </option>
            ))}
          </select>
        </label>
      )}

      <section aria-label={t("mentor.conversation")} className="mt-4 min-h-64 flex-1">
        {empty ? (
          <div className="rounded-card border border-dashed border-border p-6 text-center">
            <h2 className="text-h3">{t("mentor.empty.title")}</h2>
            <p className="mt-1 text-text-muted">{t("mentor.empty.text")}</p>
            <ul className="mt-5 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((key) => (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => send(t(`mentor.suggestions.${key}`))}
                    className="min-h-11 rounded-full border border-primary/40 bg-surface px-4 text-sm font-semibold text-primary hover:bg-primary-soft"
                  >
                    {t(`mentor.suggestions.${key}`)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <ol className="space-y-3">
            {messages.map((message) => (
              <ChatBubble key={message.id} message={message} onSpeak={voice ? speak : undefined} />
            ))}
          </ol>
        )}

        {/* Status changes are announced politely to assistive technology. */}
        <div aria-live="polite" className="mt-3">
          {(sending || loadingHistory) && (
            <p className="flex items-center gap-2 text-sm text-text-muted">
              <span className="flex gap-1" aria-hidden="true">
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
              </span>
              {sending ? t("mentor.thinking") : t("common.loading")}
            </p>
          )}
          {failed && (
            <div role="alert" className="rounded-control bg-danger-soft p-4">
              <p className="font-medium text-danger-text">{failed.reason}</p>
              <p className="mt-1 text-sm">{t("mentor.notSent", { text: failed.text })}</p>
              <Button
                variant="secondary"
                className="mt-3"
                icon={<RotateCw size={16} aria-hidden="true" />}
                onClick={() => send(failed.text)}
              >
                {t("common.retry")}
              </Button>
            </div>
          )}
        </div>
        <div ref={endRef} />
      </section>

      {/* Composer: sticks above the mobile bottom navigation. */}
      <form
        onSubmit={onSubmit}
        className="sticky bottom-20 mt-4 flex items-end gap-2 rounded-card border border-border bg-surface p-2 shadow-card md:bottom-4"
      >
        <label htmlFor="mentor-input" className="sr-only">
          {t("mentor.inputLabel")}
        </label>
        <textarea
          id="mentor-input"
          rows={1}
          value={input}
          maxLength={MAX_LENGTH}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={transcribing ? t("mentor.transcribing") : t("mentor.placeholder")}
          className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 outline-none"
        />
        {voice && (
          <button
            type="button"
            onClick={recorder.recording ? recorder.stop : recorder.start}
            aria-label={recorder.recording ? t("mentor.stopRecording") : t("mentor.startRecording")}
            aria-pressed={recorder.recording}
            disabled={transcribing}
            className={`flex size-11 shrink-0 items-center justify-center rounded-full ${
              recorder.recording ? "bg-danger text-white" : "text-primary hover:bg-primary-soft"
            }`}
          >
            {recorder.recording ? <Square size={18} aria-hidden="true" /> : <Mic size={20} aria-hidden="true" />}
          </button>
        )}
        <button
          type="submit"
          aria-label={t("mentor.send")}
          disabled={!input.trim() || sending}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-white transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send size={18} aria-hidden="true" />
        </button>
      </form>
      {!voice && status.data && (
        <p className="mt-2 text-center text-sm text-text-muted">{t("mentor.voiceUnavailable")}</p>
      )}
    </div>
  );
}
