import type { VoiceInputState } from "@t3tools/client-runtime/voice-input";
import { useEffect, useRef, type RefObject } from "react";

import { isCommandPaletteOpen } from "../commandPaletteBus";

// Long enough that only a deliberate hold starts recording, never a lingering keypress.
export const SPACE_HOLD_MS = 1500;
export const SPACE_DOUBLE_TAP_MS = 300;

type SpaceDictationInput = {
  enabled: boolean;
  disabled: boolean;
  formRef: RefObject<HTMLElement | null>;
  speech: { available: boolean; state: VoiceInputState; stop(): Promise<void> };
  /** Removes the space the held key typed, then starts recording. */
  startHold(): Promise<void>;
  /** Removes the space the previous tap typed. */
  removeTypedSpace(): void;
  submit(): void;
};

const isIdle = (state: VoiceInputState) => state.phase === "idle" || state.phase === "error";

/**
 * Hold Space in the composer to dictate, release to stop; tap Space twice quickly to send.
 * A tap still types a space, so normal typing is unchanged.
 */
export function useSpaceDictation(input: SpaceDictationInput) {
  const current = useRef(input);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- publishes committed inputs to the window keyboard listeners
  useEffect(() => {
    current.current = input;
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the window keyboard listeners while Space dictation is on
  useEffect(() => {
    if (!input.enabled || typeof window === "undefined") return;
    let press: {
      timer: number | null;
      typedSpace: boolean;
      starting: Promise<void> | null;
    } | null = null;
    let lastTap: { at: number; typedSpace: boolean } | null = null;

    const inComposer = (target: EventTarget | null) =>
      target instanceof HTMLElement &&
      (target.isContentEditable || target instanceof HTMLTextAreaElement) &&
      !!current.current.formRef.current?.contains(target);

    const release = (asTap: boolean) => {
      const ended = press;
      press = null;
      if (!ended) return;
      if (ended.timer !== null) window.clearTimeout(ended.timer);
      if (ended.starting) {
        void ended.starting.then(() => current.current.speech.stop());
        return;
      }
      lastTap = asTap ? { at: performance.now(), typedSpace: ended.typedSpace } : null;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const isSpace =
        event.code === "Space" &&
        !event.shiftKey &&
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.isComposing;
      if (!isSpace) {
        lastTap = null;
        return;
      }
      if (press) {
        event.preventDefault();
        return;
      }
      const { speech, disabled } = current.current;
      if (
        event.repeat ||
        event.defaultPrevented ||
        isCommandPaletteOpen() ||
        !inComposer(event.target) ||
        !speech.available ||
        disabled
      ) {
        lastTap = null;
        return;
      }
      const idle = isIdle(speech.state);
      if (lastTap && performance.now() - lastTap.at <= SPACE_DOUBLE_TAP_MS) {
        event.preventDefault();
        const tap = lastTap;
        lastTap = null;
        if (tap.typedSpace) current.current.removeTypedSpace();
        current.current.submit();
        return;
      }
      lastTap = null;
      // While dictation is busy the editor is frozen; a tap only counts toward a double tap.
      if (!idle) event.preventDefault();
      const started = {
        timer: null as number | null,
        typedSpace: idle,
        starting: null as Promise<void> | null,
      };
      press = started;
      if (!idle) return;
      started.timer = window.setTimeout(() => {
        started.timer = null;
        if (press !== started || !isIdle(current.current.speech.state)) return;
        started.starting = current.current.startHold();
      }, SPACE_HOLD_MS);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") release(true);
    };
    const onBlur = () => release(false);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);
    return () => {
      if (press?.timer != null) window.clearTimeout(press.timer);
      press = null;
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [input.enabled]);
}
